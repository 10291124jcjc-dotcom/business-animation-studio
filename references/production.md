# 从项目表到可播放版本

核心脚本使用 Python 3.10+ 标准库。媒体检查和合成需要 FFmpeg 与 ffprobe。查重另需 NumPy。程序化绘制示例用 Node.js 18+、npm、FFmpeg。先执行 `python3 --version`、`ffmpeg -version` 和 `ffprobe -version`。命令均从 Skill 根目录运行。用实际文件夹替换例子里的路径。

## 1　建工作目录

```sh
python3 scripts/episode.py new ../episode-01 --title "Working Title"
```

在新目录先填 `brief.md`。表格用 UTF-8 CSV，含逗号的文字加双引号。看 [填好的示范](../examples/plan/) 学列序。ID 用 ASCII 字母开头，之后可用字母、数字、下划线或短横。多个素材或证据 ID 用单个空格分开。下表是本工具支持的用法，其他工具的帧率与结构可另行适配。

| 数据 | 说明 |
|---|---|
| evidence.csv | E 编号。kind 取 fact、claim、estimate、example、drama，依次为事实、具名说法、推算、假设、演绎。记录来源、日期、定位、英文可用陈述和限制。查过原文、算式或示例假设才填 checked=yes。无新闻时效的教学行可用 demo 作日期。不要把待核项当成可播事实。 |
| beats.csv | Q 编号。写观众问题、答案、决策、后果和回答问题的镜号。 |
| assets.csv | A 编号。name 写版本或文件名，continuity 写识别点、授权依据与范围。rights 为 own、licensed、supplied、public-domain。supplied 只说明取得方式，另核实能否发布。 |
| shots.csv | S 编号。24 fps 从 0 起，区间含入点、不含出点，覆盖整个成片。插入黑卡、结尾、留白也占帧。每行一个主问题。place、framing、action 用稳定词汇。before、after、trigger、sound 记录前后局面、触发点和声音，无声音写 silence。return_reason 与 chapter_en 可空。 |
| record.csv | C 编号。role 为演员码，start_frame 为剪辑入点，en 为显示英文，evidence 指向证据。每个 ID 对应 takes/C1.wav 等单句录音。 |
| visuals.csv | 人物、品牌、场景、道具与表演。填写造型或素材编号、关联镜号、来源、人工复核结果和例外原因。见[填写说明](visuals.md)。 |
| cues.csv | C 编号。一行一条字幕，起止为整数毫秒，换行可用竖线。与分镜分表，同一句可跨镜。估计用 draft，核实音轨后用 measured。无声动作不编造对白。 |
| repairs.csv | R 编号。版本、位置、观察到的症状、改动和复查结果。空结果视为未完成。 |

## 2　按录音排动作

能用既有合成声线时先试三句，选定语速后分别导出修净首尾的单句。录音前保留原始表，歧义人名另列读音。角色和旁白轮流发声的项目可以用随附脚本。只拿到整条混音时先对齐、实听，再手工填 cues.csv。对多人重叠发言分轨处理，勿从含音乐的总混推断角色口型。

```sh
python3 scripts/voices.py examples/plan ../voice-test --frames 444
python3 scripts/episode.py build examples/plan --lock --out ../locked-test
```

第一条命令读 record.csv 和 takes/ 中的单声道 16 位 PCM WAV。采样率统一用 24000 或 48000 Hz。用真实文件长度排出 `dry.wav`、`times.json`、按每帧能量换算的 `mouths.json` 和 `cues.csv`。默认字幕多留至多 150 毫秒，不越过下一句。重叠、越界和无声录音会报错。口型只反映开合程度。实听修正句尾、吸气、笑声和英文断句，检查后把生成的 cues.csv 放回项目。录音和效果分轨留底。

第二条命令从项目表导出带说话者和不带标记的两份英文稿、时间轴、检查报告、章节草稿和英文字幕。示例两张表已配好。未锁定时去掉 `--lock`，仅作试排。带此参数会检查必填项、时间连续性、ID、证据和实测标记，无法验证来源内容、人物授权或笑点。输出请用新目录，避免把不同剪辑的文件混用。字幕显示时间与实听不合时先修正再导出。

建项目时自动带上 `visuals.csv`。较老的项目仍可构建，续做时从模板补表。运行 `python3 scripts/visuals.py ../episode-01` 单独检查。构建也会在 `editorial_review` 中提示未复核、未知镜号或跨集撞号。脚本只看登记资料，仍需人工复核画面。成片采用后再加 `--remember-cast` 保存新角色。频道历史和具体项目一起备份。

## 3　做场面并合成

按 [18.5 秒可运行例子](../examples/customer/README.md) 渲染。客户例的 `scene.cjs` 具有完整镜头和两位虚构人物的动作。新一期要另写逐场动作和画面逻辑。时间表没有自动写实拍场面、生成新对白或作曲的功能。把本次镜头的局部帧换成全片帧，保持道具和声画入点连续。先只重绘有问题的区间，再查前后各两秒及相关返场。

先从干声加对白、声音背景、动作和音乐，导出完整混音。反复转码会损失音质，正式版用 WAV。把按最终时长保留片尾空隙的混音与无烧录字幕的画面合成。

```sh
python3 scripts/finish.py ../locked-test examples/customer/out/customer-B.mp4 examples/customer/mix.m4a ../pilot.mp4
python3 scripts/check_media.py ../pilot.mp4 ../locked-test/captions.en.srt --deep --json ../pilot-review.json
```

第二个位置参数也接受分镜文件夹，内含 S1.mp4、S2.mp4 等与 ID 同名的片段。要求视频轨为定帧率 24 fps H.264 yuv420p，分段的分辨率、编码配置和时间基相同。剪小段导出时显式用 `-r 24 -fps_mode cfr`，少一帧都要查。脚本按顺序拼接画面，使用指定混音、软字幕及章节。它保留输入分辨率，正式片应以 1920×1080 重绘。总混的时长与画面应一致，不能靠截尾消掉余音。合成后再核对每个接缝，不要只看返回码。

## 4　验收和返修

```sh
python3 scripts/check_media.py ../final.mp4 ../episode-01/locked/captions.en.srt --delivery --deep --json ../final-review.json
python3 scripts/repeat_scan.py ../final.mp4 ../pairs.csv
```

- `--delivery` 验收本项目 1080p 标准，试片可省。深查会解码全片，报告近黑、近静止、长静音、综合响度与真峰值。0 表示没有阻断项，仍可能有 review。1 表示技术错误，2 表示输入或工具问题。检测阈值是内部提示。画面、字幕位置、穿模、音色和事实需人工复查。
- 查重每秒采 4 帧，比较缩到 32×18 的 RGB。默认找相隔至少 6 秒、连续相似至少 1.75 秒的区间，排除深黑画面，最多 200 对。每对回到原尺寸看各自前后两秒。过多误报可调低 `--threshold`。过短或换角度的重复可能漏检。报告无命中不等于没有重复。
- 处理相似镜头前先写出两次的差异。**留**，同物发生实质变化。**缩**，观众已认出旧地点。**改**，只换了文字或旁白。复查同一手势跨地点的滥用，特别是举牌、写字、站着讲和同模板数字变化。
- 第一遍静音关字幕，问谁想要什么、谁付了钱。第二遍遮画，问哪句话被效果声盖住、哪句出现多余尾音。第三遍正常速度开字幕，查讲价位置、简写数字、手部、道具、黑卡和结尾。把进度条拖到最后确认停留。无障碍字幕可写关键的非语音声音，但不要泄露梗。
- 对每条修复记录版本和验收证据。若未全片人工通看，列出只抽看的位置。为观众准备三个不带答案的问题，分别查因果、金额、换条件后能否应用。发布后的真实留存数据单独记录，不从剪辑报告推算。

## 5　发布包

保存正式 MP4、同版本的带时间英文 SRT、缩图、标题、说明、置顶评论建议、来源和质检报告。按 `release.md` 复查。嵌入章节和 YouTube 描述章节可以不同，平台章节需确认当前要求和实际起点，不要直接照贴短试片的章节草稿。参考片里最后的 Subscribe 只有六秒。发布与可见性操作独立于制作，未实际发布时不要声称已上线。
