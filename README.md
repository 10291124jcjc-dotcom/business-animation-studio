# 英文商业动画工作室

**Business Animation Studio** · Codex Skill · 中文制作说明 · English on screen

从一条正在发展的新闻出发，把一笔真实的生意变成观众能看懂的选择。用一张报价单、一根变化的计数器或一枚消失的硬币，让角色亲自演出后果。

[进入 Skill](SKILL.md) · [逐段看片](references/buffett/README.md) · [选题和编剧](references/story.md) · [表演与声音](references/directing.md) · [选角与视觉核对](references/visuals.md) · [制作与质检](references/production.md)

## 参考成片

<img src="references/buffett/Thumbnail-A.jpg" alt="Warren Buffett examines the offer. 12½¢ SHORT." width="480">

**Warren Buffett Tried to Sell. He Took Over Instead.**
12:42.250 · 1920 × 1080 · 24 fps · 英语立体声 · 278 条定时字幕 · 13 个内嵌章节

原片名为 `Buffett-1080p.mp4`，304,882,656 字节。完整离线包把它放在 `references/buffett/`。轻量版可直接使用已有同版成片。GitHub 发行包约定将原片作为 `v1.0.0` 的独立附件，避免把大文件放进 Git 历史。仓库维护者和获授权的成员可从 Releases 获取已发布附件。

| 想查什么 | 看哪里 |
|---|---|
| 开场怎样在 19 秒内讲清两个人的冲突 | [12 个片段导读](references/buffett/README.md) · [带时间英文字幕](references/buffett/buffett.en.srt) |
| 哪些镜头重复，哪些有必要回来 | [177 段取样记录](references/buffett/visual-index.csv) · [近似画面候选](references/buffett/repeat-candidates.csv) |
| 观众会在何处改判断 | [32 个情绪与问题节点](references/buffett/emotion.csv) · [字卡时间表](references/buffett/cards.csv) |
| 最后一封信和黑底结尾怎样衔接 | [章节](references/buffett/chapters.csv) · [成片技术检查](references/buffett/qa.json) |
| 标题怎样配缩图 | [标题](references/buffett/Title.txt) · [A 版缩图](references/buffett/Thumbnail-A.jpg) · [说明](references/buffett/Description.txt) · [置顶问题](references/buffett/Pinned-comment.txt) |

```sh
python3 scripts/reference.py --find 硬币
python3 scripts/reference.py references/buffett/Buffett-1080p.mp4 --at B123 --still ../coin.jpg
```

第一条只查本地索引。第二条核对原片和配套字幕的 SHA-256，再用 FFmpeg 按指定编号取一帧。已下载的原片可放在任何目录，替换命令里的路径即可。

## 安装和使用

把含 `SKILL.md` 的整个文件夹命名为 `business-animation-studio`。放到项目的 `.agents/skills/` 或个人的 `~/.agents/skills/` 目录。Windows 可用 `%USERPROFILE%\.agents\skills\business-animation-studio`。重新打开 Codex 会话后输入下面任一句。

> 用 $business-animation-studio 找过去三天英语市场值得拍的 AI、科技、金融热点，给我最有戏的三个。先说明为什么今天值得看。

> 用 $business-animation-studio 改这段英文剧本。让角色自己谈价，拿掉观众已经看懂的解释，把算式和真实引语标出来源。

> 用 $business-animation-studio 从定稿做到前 60 秒。参考巴菲特片开头的角色互动和黑底转折，给我 B 版配音、试听文件和可播放样片。

> 用 $business-animation-studio 检查这条片。逐处列出同场景同动作、音画断点和字幕剧透。修完后复测并导出 1080p。

## 开新一集时检查人物和品牌

每位真实人物出图前，先主动搜近期真人照片并核实拍摄日期、身份与来源。旧片只供美术风格参考。出图后遮住姓名与标志对照照片，确认能认出来。普通配角逐集重新选，保留频道笔触和动作控制。逐公司查证事件发生时的标志与负责人，按剧情安排出镜。对照真实页面、信件或现场资料，复看文字、操作反馈和人物动作。见[选角和画面核对](references/visuals.md)、[示例登记表](examples/plan/visuals.csv)和[往期角色](assets/cast-history.csv)。

```sh
python3 scripts/visuals.py examples/plan
```

新项目的 `visuals.csv` 随模板生成。构建时会报告跨集造型编号冲突和未复核项。此检查不识别图片中的人脸，仍需人工对比。选角采用后，在自己的项目上运行 `python3 scripts/visuals.py ../episode-01 --remember-cast`，将新角色登记到同级的 `cast-history.csv`。

## 跑通一个小场景

[第一位付费客户](examples/customer/README.md) 是虚构的教学短片。每月收费 10 美元，每人服务器费 12 美元，销售却在庆祝用户破千。两个镜头版本共享同一条英文混音。

![Customer scene contact sheet](examples/customer/stills.jpg)

从本目录运行以下命令。需要 Python 3.10+、Node.js 18+、npm 和带 libx264 的 FFmpeg / ffprobe。首次安装绘图库和字体需要联网。没有 Node 时仍可直接使用选题、剧本、项目表、声音和审片工具。

```sh
python3 -m unittest discover -s tests
python3 scripts/voices.py examples/plan ../voice-test --frames 444
python3 scripts/episode.py build examples/plan --lock --out ../locked-test
cd examples/customer
npm ci --ignore-scripts
npm run render
npm run render -- A
cd ../..
python3 scripts/check_media.py examples/customer/out/customer-B.mp4 ../locked-test/captions.en.srt --deep
```

用 `python3 scripts/episode.py new ../my-episode` 建一个空项目。参照 [完整表格和干声](examples/plan/) 与 [分镜合成说明](references/production.md)。示例复用了项目的绘图、动作、口型和声音流程。下一集仍需核查新闻、编写分镜、准备获准的角色和素材、录制新台词、设计表演并实际审片。脚本不代替这些创作判断，也不会自动对外发布。

## 使用范围

本包保存自有项目的制作方法、参考成片资料与原创练习。未收录对标频道的原片、完整字幕或第三方人物照片库。参考视频、缩图及音频仅供项目团队在有权限的范围内使用。示例通过 npm 取得字体与绘图库，按各自许可证使用。资料更新、站内发布和外发均独立于本地试跑。
