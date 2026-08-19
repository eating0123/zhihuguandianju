# Cloudflare 动态部署

本项目使用 Cloudflare Pages 承载前端，并通过 Pages Functions 提供动态接口：

- `/api/rooms`：使用 D1 保存多设备房间状态；
- `/api/ai`：在服务端代理 AI 请求；
- 单设备模式仍使用浏览器本地存储，不依赖 D1 或模型密钥。

## 1. 创建 Pages 项目

在 Cloudflare 控制台选择 **Workers & Pages → Create application → Pages → Connect to Git**，连接本项目的 GitHub 仓库。

构建设置：

- Production branch：`main`
- Build command：`npm run build`
- Build output directory：`dist`
- Root directory：留空

仓库中的 `functions/` 会由 Cloudflare 自动识别为 Pages Functions，不需要单独部署服务器。

## 2. D1 配置

正式数据库为 `tanpai-db`，绑定名称为 `DB`。数据库 ID 已保存在 `wrangler.jsonc`，它不是密钥，可以安全提交。

首次部署前执行：

```bash
npx wrangler d1 migrations apply tanpai-db --remote
```

迁移内容如下：

```sql
CREATE TABLE IF NOT EXISTS tandao_rooms (
  room_code TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_tandao_rooms_updated_at
  ON tandao_rooms(updated_at);
```

SQL 保存在 `migrations/0001_tandao_rooms.sql`。

## 3. 绑定数据库

`wrangler.jsonc` 已包含 D1 绑定。使用 Wrangler 部署时无需在控制台重复设置。

如果改用 Cloudflare 控制台管理绑定，则进入 Pages 项目：

**Settings → Bindings → Add → D1 database binding**

- Variable name：`DB`
- D1 database：选择 `tanpai-db`

生产环境和预览环境都需要绑定。绑定后重新部署一次。

Cloudflare 不需要旧环境中的 `DATABASE_URL`。

## 4. 配置 AI（可选）

在 Pages 项目的 **Settings → Variables and Secrets** 中添加：

- `DEEPSEEK_API_KEY`：Secret，DeepSeek API Key
- `DEEPSEEK_API_BASE`：可选，默认 `https://api.deepseek.com`
- `DEEPSEEK_MODEL`：可选，默认 `deepseek-chat`

如果未配置 DeepSeek，也可以继续使用原来的 Eazo 服务：

- `EAZO_APP_ID`：Secret
- `EAZO_PRIVATE_KEY`：Secret
- `EAZO_APP_AI_API_BASE`：可选，Secret
- `EAZO_AI_MODEL_KEY`：可选，Secret

不配置这些变量时，游戏会自动使用本地事件库和确定性回退，仍然可以完整游玩。

不要上传本地 `.env`；项目已忽略所有 `.env*` 和 `.dev.vars*` 文件。

## 5. 免费额度

选择 Workers Free 计划即可。Cloudflare 前端静态资源免费；动态接口和 D1 使用免费额度。免费额度耗尽时，请求会暂时失败并在额度重置后恢复，不需要自动升级到付费计划。

外部 AI 服务不属于 Cloudflare 免费额度；是否收费取决于模型服务商。不配置 AI 密钥即可避免这部分费用。
