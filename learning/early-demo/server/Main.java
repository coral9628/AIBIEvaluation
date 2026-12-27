import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.file.*;
import java.io.*;
import java.util.*;
import java.math.BigDecimal;
import java.util.stream.Collectors;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Main {
    static final Path root=Path.of("runtime");
    static final String[] fields={"key","group","question","gold","proof","risk","A","B","C"};
    static final Set<String> versions=Set.of("A","B","C");
    static final Set<String> statuses=Set.of("待分析","处理中","待复测");
    static String origin;
    static int sequence;
    static String quote(String str){
        return "\""+str.replace("\\","\\\\").replace("\"","\\\"").replace("\n","\\n")
            .replace("\r","\\r").replace("\t","\\t")+"\"";
    }
    static String json(Map<String,String> map){
        return map.entrySet().stream().map(e->quote(e.getKey())+":"+quote(e.getValue()))
            .collect(Collectors.joining(",","{","}"));
    }
    static String array(List<String> values){return "["+String.join(",",values)+"]";}
    static Map<String,String> params(String raw) {
        Map<String,String> out=new HashMap<>();
        if(raw!=null) for(String s:raw.split("&")){
            String[] pair=s.split("=",2);
            if(pair.length==2) out.put(pair[0],URLDecoder.decode(pair[1],UTF_8).replaceAll("\\p{Cc}"," ").strip());
        }
        return out;
    }
    static void check(boolean ok,String msg){if(!ok)throw new IllegalArgumentException(msg);}
    static String need(Map<String,String> m,String k){
        String v=m.getOrDefault(k,"");
        check(!v.isBlank() && v.length()<=500,"请检查必填字段和长度（最多 500 字）");
        return v;
    }
    static List<String> lines(Path f)throws IOException{
        return Files.exists(f)?Files.readAllLines(f):new ArrayList<>();
    }
    static void save(Path f,List<String> rows)throws IOException{
        Path temp=Files.createTempFile(root,"writing-",".tmp");
        try{
            Files.write(temp,rows,UTF_8);
            Files.move(temp,f,StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);
        }finally{Files.deleteIfExists(temp);}
    }
    static List<String> bank()throws IOException{
        List<String> rows=Files.readAllLines(Path.of("data/seed.tsv"));
        rows.addAll(lines(root.resolve("added.tsv")));
        return rows;
    }
    static List<String> ids()throws IOException{
        try(var files=Files.list(root)){
            return files.map(f->f.getFileName().toString()).filter(n->n.matches("\\d+\\.run"))
                .map(n->n.split("\\.")[0]).sorted(Comparator.reverseOrder()).toList();
        }
    }
    static Path file(String id){
        check(id.matches("\\d{13}"),"无效任务编号");
        Path f=root.resolve(id+".run");
        check(Files.isRegularFile(f),"没有找到任务");
        return f;
    }
    static Map<String,String> parse(String s,String... keys){
        String[] values=s.split("\t",-1);
        Map<String,String> out=new LinkedHashMap<>();
        for(int i=0;i<keys.length;i++)out.put(keys[i],values[i]);
        return out;
    }
    // Replay only. Replace this boundary with an identity-scoped BI client.
    static String answer(Map<String,String> row,String version){return row.get(version);}
    static boolean matches(String gold,String actual){
        if(gold.endsWith("%")!=actual.endsWith("%"))return false;
        if(gold.endsWith("%")){
            gold=gold.substring(0,gold.length()-1);
            actual=actual.substring(0,actual.length()-1);
        }
        try{return new BigDecimal(gold).compareTo(new BigDecimal(actual))==0;}
        catch(NumberFormatException ex){return gold.equals(actual);}
    }
    static String run(String a,String b,String scope)throws IOException{
        check(versions.contains(a)&&versions.contains(b)&&!a.equals(b),"请选择不同版本");
        List<String> data=new ArrayList<>();
        long ts=System.currentTimeMillis();
        while(Files.exists(root.resolve(ts+".run")))ts++;
        String id=Long.toString(ts);
        data.add(String.join("\t",id,a,b,scope));
        for(String row:bank()){
            var item=parse(row,fields);
            if(scope.equals("全部") || scope.equals(item.get("group")) || scope.equals("单题 · "+item.get("key"))){
                data.add(row);
            }
        }
        check(data.size()>1,"该范围没有用例");
        save(root.resolve(id+".run"),data);
        return id;
    }
    static String report(String id)throws IOException{
        List<String> data=lines(file(id));
        var meta=parse(data.remove(0),"id","a","b","scope");
        var results=new ArrayList<String>();
        for(String line:data){
            var item=parse(line,fields);
            for(String side:List.of("a","b")){
                String value=answer(item,meta.get(side));
                item.put(side,value);
                item.put(side+"Pass",Boolean.toString(matches(item.get("gold"),value)));
            }
            Path note=root.resolve(id+"-"+item.get("key")+".txt");
            if(Files.exists(note))item.putAll(parse(lines(note).get(0),"status","note"));
            results.add(json(item));
        }
        return "{\"meta\":"+json(meta)+",\"rows\":"+array(results)+"}";
    }
    static String state()throws IOException{
        List<String> tasks=ids();
        List<String> history=new ArrayList<>();
        for(String id:tasks){
            try(var reader=Files.newBufferedReader(file(id))){
                history.add(json(parse(reader.readLine(),"id","a","b","scope")));
            }
        }
        var cases=bank().stream().map(s->json(parse(s,fields))).toList();
        return "{\"cases\":"+array(cases)+",\"history\":"+array(history)+",\"report\":"+report(tasks.get(0))+"}";
    }
    static synchronized String api(String path,Map<String,String> p)throws IOException{
        switch(path){
            case "/api/state":return state();
            case "/api/report":return report(need(p,"id"));
            case "/api/run":
                run(need(p,"a"),need(p,"b"),need(p,"scope"));
                return state();
            case "/api/case":{
                var rows=lines(root.resolve("added.tsv"));
                check(bank().stream().anyMatch(s->parse(s,fields).get("group").equals(p.get("group"))),"场景无效");
                check(Set.of("0","1").contains(p.get("risk")),"风险设置无效");
                p.put("key","U"+(rows.size()+1));
                rows.add(Arrays.stream(fields).map(k->need(p,k)).collect(Collectors.joining("\t")));
                save(root.resolve("added.tsv"),rows);
                return state();
            }
            case "/api/note":{
                String id=need(p,"id"), key=need(p,"key"), status=need(p,"status");
                check(statuses.contains(status),"状态无效");
                check(lines(file(id)).stream().skip(1).anyMatch(s->s.startsWith(key+"\t")),"题目不存在");
                save(root.resolve(id+"-"+key+".txt"),List.of(status+"\t"+need(p,"note")));
                return report(id);
            }
            default:throw new IllegalArgumentException("接口不存在");
        }
    }
    static void send(HttpExchange ex,int code,String mime,String body)throws IOException{
        byte[] bytes=body.getBytes(UTF_8);
        ex.getResponseHeaders().set("Content-Type",mime+"; charset=utf-8");
        ex.getResponseHeaders().set("Cache-Control","no-store");
        ex.sendResponseHeaders(code,bytes.length);
        try(var stream=ex.getResponseBody()){stream.write(bytes);}
    }
    static void handle(HttpExchange ex)throws IOException{
        String path=ex.getRequestURI().getPath();
        String mime="application/json";
        try{
            check(origin.equals("http://"+ex.getRequestHeaders().getFirst("Host")),"请使用启动窗口中的地址");
            if(path.startsWith("/api/")){
                boolean read=path.equals("/api/state")||path.equals("/api/report");
                check(ex.getRequestMethod().equals(read?"GET":"POST"),"请求方式错误");
                String data=ex.getRequestURI().getRawQuery();
                if(!read){
                    check("demo".equals(ex.getRequestHeaders().getFirst("X-BI")),"请求来源错误");
                    byte[] body=ex.getRequestBody().readNBytes(32769);
                    check(body.length<=32768,"请求过长");
                    data=new String(body,UTF_8);
                }
                send(ex,200,mime,api(path,params(data)));
            }else{
                String name=path.equals("/")?"index.html":path.substring(1);
                if(!Set.of("index.html","vue.js","app.js","style.css").contains(name)){
                    send(ex,404,"text/plain","Not found");return;
                }
                send(ex,200,name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":"text/html",
                    Files.readString(Path.of("web",name)));
            }
        }catch(IllegalArgumentException e){send(ex,400,mime,json(Map.of("error",e.getMessage())));}
        catch(Exception e){e.printStackTrace();send(ex,500,mime,json(Map.of("error","本地读写失败，请检查服务窗口")));}
    }
    public static void main(String[] args)throws Exception{
        int port=args.length==0?18763:Integer.parseInt(args[0]);
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",port),0);
        origin="http://127.0.0.1:"+port;
        Files.createDirectories(root);
        if(ids().isEmpty())run("A","B","全部");
        server.createContext("/",Main::handle);
        server.start();
        System.out.println("Open "+origin+"  |  Ctrl+C to stop");
    }
}
