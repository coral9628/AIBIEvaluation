# AI BI Evaluation

制造业 BI Agent 回归评测工具及 AI 产品经理学习资料。

## 目录

- [多轮对话评测 P0 需求文档及验收步骤](app/多轮对话评测PRD.md)

- [app](app/README.md) 当前 Vue 3、TypeScript、Fastify、SQLite 模拟工作台
- [learning/week1.md](learning/week1.md) 制造业 BI 业务学习资料
- [learning/early-demo](learning/early-demo/README.md) 早期 Java 演示、需求文档与技术验证

## 启动当前版本

安装 Node.js 24.15 及以上的 24.x 版本，在 app 目录执行

```sh
npm ci
npm run build
npm test
npm start
```

默认访问 http://127.0.0.1:18765/ 。源码包不包含 Node 运行时、依赖目录和本地数据库。Windows start.cmd 需要系统已安装 Node。

## 设计边界

Agent、账号与业务数据均为模拟。真实公司登录和 SSE 协议尚未接入。请勿提交密码、Token、客户数据或公司内部接口凭证。使用公司资料前确认允许公开的范围。
