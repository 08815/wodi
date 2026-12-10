# 谁是卧底 · 云端部署指南（免费长期在线）

目标：游戏跑在云端，**关闭/不使用自己的电脑也一直在线**，账号与战绩长期保存在 PostgreSQL。

技术组成：`Node(应用) + Docker Compose + Caddy(自动 HTTPS) + Neon(PostgreSQL) + DuckDNS(免费子域名)`。

---

## 方案 B（最省事）：Render 一键部署

不想折腾服务器时，用 Render 免费托管（自动 HTTPS + 长期子域名 `*.onrender.com`）：

1. 用 GitHub 登录 https://render.com 。
2. 在 Neon 建免费数据库，复制连接串（见第 2 节）。
3. Render Dashboard → **New → Blueprint** → 选择仓库 `08815/wodi`。
4. 按提示填入 `DATABASE_URL`（Neon 连接串），点击 **Apply**。
5. 等待部署完成，得到 `https://wodi-xxxx.onrender.com`，即长期链接。

> 免费实例约 15 分钟无访问会休眠，首次访问需等待 30–60 秒冷启动。可用免费监控（如 UptimeRobot）每 5 分钟访问 `/healthz` 保持常醒。
> 进行中的对局在休眠/重启时会中断；已完成战绩保存在 Neon，不会丢失。

---

## 0. 前置准备

| 需要 | 用途 | 费用 |
|---|---|---|
| GitHub 仓库 | 存放代码，VM 上 `git clone` | 免费 |
| Google Cloud 或 Oracle Cloud 账号 | 免费的永久云主机 | 免费（需信用卡验证） |
| Neon 账号 | 免费托管 PostgreSQL | 免费 |
| DuckDNS 账号 | 免费子域名 + HTTPS | 免费 |

> 说明：真正“永久免费且不休眠”的只有免费云主机（GCP e2-micro / Oracle Always Free）。PaaS 免费档会休眠，不满足“一直在线”。

---

## 1. 推送代码到 GitHub

在本机项目目录执行（把 URL 换成你的仓库）：

```bash
git init
git add .
git commit -m "init: 谁是卧底 + 科技感改版"
git branch -M main
git remote add origin https://github.com/你的用户名/仓库名.git
git push -u origin main
```

> `.env` 已在 `.gitignore` 中，不会被提交。

---

## 2. 创建 Neon 数据库

1. 登录 https://neon.tech 创建项目，区域尽量选 `Singapore`（离中国大陆较近）。
2. 复制 **Connection string**，形如：
   `postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. 表结构由应用启动时自动创建，无需手动导入。

---

## 3. 创建免费子域名（DuckDNS）

1. 登录 https://www.duckdns.org ，创建一个子域名，例如 `whoisundercover`。
2. 把 `current ip` 填成云主机公网 IP（后面拿到 IP 再回来填）。
3. 最终域名：`whoisundercover.duckdns.org`。

---

## 4. 创建免费云主机

### 方案 A：Google Cloud e2-micro（推荐，稳定）
1. 开通 GCP，创建 VM：区域选 `us-central1` / `us-west1` / `us-east1`，机型 `e2-micro`（免费档）。
2. 启动磁盘 30GB 标准盘，操作系统 Ubuntu 22.04/24.04。
3. 防火墙放行 `tcp:80,443`（和 SSH 22）。
4. 记下公网 IP，回 DuckDNS 更新。

### 方案 B：Oracle Cloud Always Free（大陆延迟略好）
1. 注册时 home region 选 **Japan / South Korea / Singapore**。
2. 创建 Ampere ARM 实例（Always Free 额度）。
3. 安全列表放行 80/443，实例内 `ufw` 也要放行。

> GCP 每月免费出站流量约 1GB（北美），流量大时可能有小额费用；Oracle 免费流量更多。

---

## 5. 在云主机上安装 Docker

SSH 登录后执行：

```bash
sudo apt update
sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# 重新登录 SSH，或执行 newgrp docker
```

---

## 6. 拉取代码并配置环境

```bash
git clone https://github.com/你的用户名/仓库名.git undercover
cd undercover
cp deploy/env.production.example .env
nano .env
```

填写 `.env`：

```
SITE_ADDRESS=whoisundercover.duckdns.org
DATABASE_URL=postgresql://...neon...?sslmode=require
DATABASE_SSL=true
PORT=3000
APP_ORIGIN=https://whoisundercover.duckdns.org
```

> `APP_ORIGIN` 必须和公网地址完全一致（含 `https://`，不带结尾斜杠）。

---

## 7. 启动

```bash
bash deploy/start.sh
```

> 也可以用一条命令完成初始化（自动安装 Docker、生成 `.env` 并启动）：
>
> ```bash
> bash deploy/bootstrap.sh whoisundercover.duckdns.org '你的DATABASE_URL'
> ```

首次会自动构建镜像、启动应用与 Caddy，并由 Caddy 自动申请 HTTPS 证书（10~60 秒）。

查看状态与日志：

```bash
docker compose ps
docker compose logs -f caddy
docker compose logs -f app
```

---

## 8. 验证

- 浏览器打开：`https://whoisundercover.duckdns.org`
- 健康检查：`https://whoisundercover.duckdns.org/healthz` 应返回 `{"ok":true,...}`
- 注册账号 → 玩一局 → 个人中心能看到战绩。
- 登录后刷新页面仍保持登录（会话已存库）。

---

## 9. 备份（数据长期保存）

Neon 自带恢复能力；再叠加每日本地备份：

```bash
# 手动备份
bash deploy/backup.sh

# 每天 03:00 自动备份
crontab -e
# 加入：
0 3 * * * cd /home/你的用户/undercover && bash deploy/backup.sh >> backups/cron.log 2>&1
```

备份文件在 `backups/`。可定期下载到本地或对象存储。

---

## 10. 关闭 / 启动 / 更新

```bash
# 关闭游戏（数据保留）
bash deploy/stop.sh

# 重新启动
bash deploy/start.sh

# 检查线上健康状态
bash deploy/check.sh

# 更新代码后重新部署（git pull + 重建启动）
bash deploy/update.sh
```

---

## 11. 常见问题

- **证书申请失败**：确认 80 端口对外开放，DuckDNS 已指向本机公网 IP。
- **登录后掉登录**：必须用 `https://` 访问，且 `APP_ORIGIN` 与域名一致。
- **502**：看 `docker compose logs app`，多为 `DATABASE_URL` 错误或数据库未就绪。
- **数据库连不上**：确认连接串包含 `sslmode=require`，且 `DATABASE_SSL=true`。
- **大陆访问慢**：免费主机在境外，属正常现象。要更快需香港/国内付费主机（国内需备案）。
- **重启后对局消失**：进行中的房间在内存中，重启会中断当前局；已完成战绩永久保存。

---

## 12. 安全说明

- `.env` 含数据库密码，切勿提交到 Git。
- 单实例部署，不要开多个副本（Socket.IO 与倒计时依赖单实例内存）。
- 建议只开放 80/443/22，SSH 使用密钥登录。
