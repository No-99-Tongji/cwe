# 部署手册

> 事实来源：`.github/workflows/deploy.yml`。本文件描述它做了什么，以及 CI 之外需要人工处理的部分。
> 改部署行为时请以 workflow 为准，并同步更新本文件。

## 架构

```
浏览器 ──HTTPS──> Cloudflare（chinesewitheasepinyin.com，橙色云代理）
                     │
                     │ HTTPS 回源 :443
                     ▼
              源站 47.77.202.252
              cwe-tls.service  :443   Node TLS 终结器（/opt/cwe-app/tls-proxy.mjs）
                     │
                     │ HTTP 127.0.0.1:3000
                     ▼
              cwe.service      :3000  vinext standalone（/opt/cwe-app/current/server.js）
```

- 源站公网只开 443；应用只监听 `127.0.0.1:3000`，外网无法直连
- 80 端口保持空闲，只给 certbot 续期做 HTTP-01 验证
- 没有 nginx：TLS 由 40 行的 Node 脚本终止

## 日常部署

```bash
git push origin main
```

GitHub Actions 会自动完成：构建 → 补齐 React 运行时依赖 → 隔离冒烟测试 → scp 上传 → 解压到新 release → 切换 `current` 软链 → 重启 systemd → 健康检查。健康检查失败时 job 直接失败，不会切到坏版本。

- 查看运行：`gh run list -R No-99-Tongji/cwe`
- 跟踪某次运行：`gh run watch <run-id> -R No-99-Tongji/cwe`
- 手动触发：Actions 页面点 **Run workflow**，或 `gh workflow run deploy.yml -R No-99-Tongji/cwe --ref main`

只改文档不会触发部署：workflow 的 `push` 配置了 `paths-ignore: ["docs/**", "**/*.md"]`。注意 `paths-ignore` 只在**全部**改动文件都被忽略时才跳过——代码和文档混合推送仍然会部署。

## 回滚

不需要重新构建，直接切软链：

```bash
ssh -i CWE.pem root@47.77.202.252
ls -1dt /opt/cwe-app/releases/*/          # 最近 3 个版本，按时间倒序
ln -sfn /opt/cwe-app/releases/<目标 sha> /opt/cwe-app/current
systemctl restart cwe
curl -fsSk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/
```

服务器只保留最近 3 个 release。注意这是**临时回滚**：下一次 CI 部署会重新指向最新构建。需要永久回滚就用 `git revert` 后推送。

## 服务器布局

| 路径 | 说明 |
| --- | --- |
| `/opt/cwe-app/releases/<sha>/` | 每次部署的 standalone 产物（自带运行时 node_modules） |
| `/opt/cwe-app/current` | 指向当前 release 的软链 |
| `/opt/cwe-app/tls-proxy.mjs` | TLS 终结器，每次部署由 CI 重写 |
| `/opt/cwe-app/.env` | 可选，运行时变量（Supabase 等），不在 git 里 |
| `/opt/cwe-app/data/classroom/rooms.sqlite` | 课堂互动室专用存储，通过 `CWE_CLASSROOM_DB_PATH` 指定，随应用重启和版本切换保留 |
| `/etc/systemd/system/cwe.service.d/90-classroom-storage.conf` | 为课堂互动室设置 `CWE_CLASSROOM_DB_PATH=/opt/cwe-app/data/classroom/rooms.sqlite`，由应用服务加载 |
| `/etc/systemd/system/cwe.service` | 应用服务，每次部署由 CI 重写 |
| `/etc/systemd/system/cwe-tls.service` | TLS 终结器服务，每次部署由 CI 重写 |
| `/etc/letsencrypt/live/chinesewitheasepinyin.com/` | 证书 |
| `/opt/cwe` | 最早的 git clone，已废弃，可安全删除 |

运行时：Ubuntu 24.04、Node v22.23.5、2 vCPU / 894MB 内存 / 4GB swap。

服务器上**不需要** `pnpm install`，也**不做**构建——重活全部在 CI 完成，服务器只负责解压和运行。

## GitHub 配置

仓库 Secrets（Settings → Secrets and variables → Actions）：

| Secret | 内容 |
| --- | --- |
| `CWE_SSH_KEY` | 登录服务器的私钥（当前即 CWE.pem 的内容） |
| `CWE_HOST` | `47.77.202.252` |
| `CWE_USER` | `root` |

只有仓库 admin 能修改 Secrets。私钥轮换后必须同步更新 `CWE_SSH_KEY`，否则部署会在 scp 阶段失败。

服务器上的 `/root/.ssh/cwe_deploy` 是只读 deploy key，只用于最早那次 `git clone`；现在部署走 scp，不再需要，可以删除。

## TLS 与证书

- Let's Encrypt，覆盖 `chinesewitheasepinyin.com` 和 `www.chinesewitheasepinyin.com`，ECDSA，有效期 90 天
- 签发方式：`certbot certonly --standalone`，通过 80 端口做 HTTP-01。Cloudflare 会把 80 回源到服务器，所以验证能通过
- 续期：`certbot.timer` 自动运行；续期时 certbot 需要独占 80 端口，而 80 目前是空的，所以**不需要停应用**
- 续期成功后由 `/etc/letsencrypt/renewal-hooks/deploy/restart-cwe-tls.sh` 自动重启 `cwe-tls` 加载新证书
- **Cloudflare SSL 模式必须是 Full 或 Full (strict)**。Flexible 会绕过源站 443，证书就白配了

检查：

```bash
certbot certificates
systemctl list-timers --all | grep certbot
```

域名变化时重新签发：

```bash
systemctl stop cwe-tls
certbot certonly --standalone -d <域名> -d www.<域名>
systemctl start cwe-tls
```

## 首次搭建（换新机器时）

1. 云平台安全组放行 22 / 80 / 443
2. 安装 Node 22（NodeSource），`corepack enable`
3. **加 swap**（894MB 内存的机器必须加，否则任何依赖操作都会把机器拖死）
4. 把公钥写入 `/root/.ssh/authorized_keys`，并更新 `CWE_SSH_KEY`
5. 为应用服务配置上述课堂存储路径，再推一次 `main`：CI 会自动创建目录、写入两个 unit、启动服务
6. 签证书（见上一节），然后 `systemctl start cwe-tls`
7. Cloudflare DNS 指向新 IP，SSL 模式设为 Full (strict)

## 已知坑

1. **vinext standalone 漏 React**：产物里的 `node_modules` 不含 `react` / `react-dom` / `scheduler`。在项目目录里运行能成功，是因为 Node 向上找到了项目的 `node_modules`；一旦脱离项目就报 `ERR_MODULE_NOT_FOUND`。CI 里的 “Complete runtime dependencies” 步骤负责补齐，并在 `/tmp` 的隔离副本上做冒烟测试。升级 vinext 后若该步骤报错，先确认上游是否已修复。
2. **不要在服务器上装依赖或构建**：894MB 内存跑 `pnpm install` 会把机器压到 SSH 连 banner 都发不出。构建一律在 CI。
3. **`.DS_Store` 导致构建失败**：macOS 上 `rm -rf dist` 之后 Finder 会立刻重建 `.DS_Store`，vinext 清理目录时报 `ENOTEMPTY`。本地构建失败时先执行 `find dist -mindepth 1 -delete`。
4. **Cloudflare SSL 模式**：见上一节，必须是 Full / Full (strict)。

## 排错

```bash
systemctl status cwe cwe-tls
journalctl -u cwe -n 50 --no-pager
journalctl -u cwe-tls -n 50 --no-pager
ss -lntp | grep -E ':443|:3000'
curl -fsSk -o /dev/null -w '%{http_code}\n' https://127.0.0.1/                        # 源站
curl -s  -o /dev/null -w '%{http_code}\n' https://chinesewitheasepinyin.com/          # 经过 Cloudflare
```

- 源站 200、域名 5xx：问题在 Cloudflare 一侧。521 = 回源 443 不通（`cwe-tls` 挂了）；526 = 源站证书不被信任（检查证书和 SSL 模式）
- 源站非 200：看 `journalctl -u cwe`，多半是运行时依赖缺失或产物损坏，重新部署一次
- scp / ssh 失败：检查 `CWE_SSH_KEY` 是否与服务端 `authorized_keys` 匹配、安全组是否放行 22
