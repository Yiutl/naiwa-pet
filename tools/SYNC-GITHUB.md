# 将新版本同步到 GitHub

仓库：https://github.com/Yiutl/naiwa-pet  
默认分支：`main`  
远程操作优先用本机已登录的 `gh` / `git`。`user-GitHub-xai` 连接器可以建仓库、改单个文本文件，但 `push_files` / `create_or_update_file` 只接受字符串内容，**不能用来传 webp/png/gif 等二进制**（硬传会损坏文件）。连接器也没有创建 GitHub Release 的接口。

## 每次发版要做的事

1. 升版本号：`package.json` 的 `version`（以及安装包、高清包文件名里的版本）。
2. 在 `CHANGELOG.md` 顶部追加一节，写清用户能感知的改动。
3. 若安装包或高清包的 Drive 链接变了，更新 `README.md` 里的下载地址和版本号，并视需要更换 `docs/preview/` 里的预览图。
4. 需要的话更新 `ROADMAP.md`、新增或补充 `PROGRESS-*.md`。文档里不要写内部消息编号、本机绝对路径、密钥、个人邮箱或公司资料。
5. 本地提交并推送，再打与版本号一致的标签。

## 不要提交的内容

以仓库根目录的 `.gitignore` 为准，主要是：

- `node_modules/`、`release/`（安装包、zip、`win-unpacked` 等）
- `dist/`、`build/`、`out/`、`coverage/`、`*.exe`、`*.zip`、`*.asar`
- `art/venv/`、`art/frames/`、`art/frames2/`、`art/guests16/`、`art/backup-*`、`art/raw/` 以及客人目录里的中间帧
- `screenshots-out/`（选几张预览放到 `docs/preview/`）
- `.env`、密钥、证书、本机设置（`naiwa-settings.json` 等）

保留：`src/`（含运行和打包所需精灵，单文件须 < 50MB）、`tools/`、`test/`、`build-res/`、`package.json`、`package-lock.json`、`art` 下的脚本和 `art/fallback-lq`、`art/hd-pack` 说明、文档和少量预览图。仓库体积尽量控制在约 150MB 以内。安装包和高清包继续放 Drive（或以后的 Releases），不要推进 git。

推送前再扫一遍：

```bash
# 在仓库根目录。不要把命中的密钥值贴到聊天或提交里。
git status
git diff --cached --stat
rg -n -i -g '!node_modules/**' -g '!*.webp' -g '!package-lock.json' \
  -e 'api[_-]?key' -e 'ghp_' -e 'github_pat_' -e 'BEGIN (RSA |OPENSSH |PRIVATE)' \
  -e '@gmail.com' -e 'quicktron' -e '/workspace/' 
```

## 用 git 推送（推荐）

在已对 GitHub 登录的环境（`gh auth status` 正常，或已配置 SSH / credential helper）：

```bash
cd /path/to/naiwa-pet
git add -A
git status    # 确认没有 release/、zip、密钥
git commit -m "Release x.y.z：简述"

# 若还没有远程：
# git remote add origin git@github.com:Yiutl/naiwa-pet.git
# 或 https://github.com/Yiutl/naiwa-pet.git

git push origin main
git tag -a vX.Y.Z -m "NaiwaPet X.Y.Z"
git push origin vX.Y.Z
```

以后也可以继续用 `user-GitHub-xai` 的 `create_repository` 建新仓库，或用 `create_or_update_file` 只改 README / CHANGELOG 这类纯文本。二进制精灵和预览图必须走 `git push`。

## 创建 GitHub Release（可选）

连接器目前只能读取 Release，不能创建。若要在 GitHub 上挂安装包（注意单文件大小限制），在已登录 `gh` 的机器上：

```bash
gh release create vX.Y.Z \
  --title "NaiwaPet X.Y.Z" \
  --notes-file CHANGELOG.md \
  path/to/NaiwaPet-Setup-X.Y.Z-x64.exe \
  path/to/NaiwaPet-HD-Sprites-X.Y.Z.zip
```

安装包超过 GitHub 建议上限时，继续把文件放在 Drive，Release 说明里贴链接即可。

## 新建公开仓库（仅首次，已完成）

首次发布时已用连接器在用户账号下创建公开仓库 `naiwa-pet`（`private: false`，`autoInit: false`），再把本地 `main` 和标签 `v1.6.1` 推上去。不要重新 `autoInit` 一个带默认 README 的仓库，以免和已有提交冲突。

## 补充（2026-12-04）
- gh 已用 Yiutl 账号登录。每次发版都执行：git push、git push origin vX.Y.Z，然后运行 gh release create vX.Y.Z release/NaiwaPet-Setup-X.Y.Z-x64.exe release/NaiwaPet-HD-Sprites-X.Y.Z.zip，把安装包和高清包作为 Release 附件上传。
