# Story Reader TTS 实现解读

## 1. 结论先说

这个项目的 TTS 不是通过后端调用云服务生成音频，也不是把文本转成 mp3 再播放。

它的实现方式是：

1. 前端上传 PDF 或 TXT。
2. Next.js API 路由负责把文件提取成纯文本。
3. 前端拿到文本后，使用浏览器内置的 Web Speech API `speechSynthesis` 逐句朗读。
4. 播放过程中用 React state 标记当前句子，并在界面上高亮。

所以这套方案的本质是：

- 后端负责“提取文本”
- 前端负责“TTS 播放”

## 2. 相关代码位置

- TTS 主要实现在 `story-reader/src/components/StoryReader.tsx`
- 文件文本提取实现在 `story-reader/src/app/api/extract/route.ts`

## 3. 整体链路

### 3.1 上传与提取文本

用户上传文件后，前端会执行 `handleFileUpload(file)`：

1. 校验扩展名，只允许 `pdf` 和 `txt`
2. 构造 `FormData`
3. `fetch("/api/extract", { method: "POST", body: formData })`
4. 服务端返回 `{ text }`
5. 前端把返回文本写入 `text` state

`/api/extract` 的逻辑很直接：

- TXT：直接 `await file.text()`
- PDF：读取 `arrayBuffer`，转成 `Buffer`，再用 `pdf-parse` 提取文本

这一步没有做语音合成，只是把用户文件变成可朗读的字符串。

## 4. TTS 的核心实现

### 4.1 使用的是浏览器原生语音合成

前端依赖的是浏览器的两个原生对象：

- `window.speechSynthesis`
- `SpeechSynthesisUtterance`

这意味着：

- 不需要额外的 TTS SDK
- 不需要 API Key
- 语音质量和可用声音由用户的浏览器与操作系统决定

### 4.2 声音列表加载

组件里有一个 `loadVoices()`，核心逻辑是：

1. 读取 `window.speechSynthesis.getVoices()`
2. 优先筛选中文声音：`lang.startsWith("zh")` 或 `lang.startsWith("cmn")`
3. 如果系统没有中文声音，则退回到全部声音
4. 转成页面下拉框使用的 `voices` state

同时在 `useEffect` 里做了两件事：

- 首次进入页面时主动加载一次声音
- 监听 `window.speechSynthesis.onvoiceschanged = loadVoices`

原因是很多浏览器的语音列表不是页面初始化时立刻可用，而是异步准备完成后才触发 `voiceschanged`。

### 4.3 朗读前先拆句

代码里的 `splitIntoSentences(text)` 使用下面这类规则切句：

- 中文句号 `。`
- 中文感叹号 `！`
- 中文问号 `？`
- 英文 `. ! ?`

实现上是对文本执行正则分割，然后：

1. `trim()` 去空白
2. 过滤空字符串

这样做的目的不是为了显示，而是为了逐句播放和逐句高亮。

### 4.4 为什么不是一次性把整篇文章交给 TTS

组件没有把整段文本直接传给一个 `SpeechSynthesisUtterance`，而是按句递归播放。

核心函数是 `speakSentence(sentences, index)`，它的工作流程是：

1. 如果 `index >= sentences.length`，说明朗读结束，重置播放状态
2. 否则创建一个新的 `SpeechSynthesisUtterance(sentences[index])`
3. 设置 `utterance.rate`
4. 设置 `utterance.voice` 和 `utterance.lang`
5. `onstart` 时把当前句索引写入 state
6. `onend` 时递归调用下一句 `speakSentence(sentences, index + 1)`
7. 最后执行 `window.speechSynthesis.speak(utterance)`

这种设计带来三个直接好处：

- 容易做“当前句高亮”
- 容易知道播放进度停在哪一句
- 对超长文本更稳，不必依赖浏览器对超长单次 utterance 的处理

## 5. 播放控制是怎么做的

### 5.1 播放

`handlePlay()` 分两种情况：

#### 情况 A：当前是暂停状态

如果 `isPaused === true`，直接调用：

- `window.speechSynthesis.resume()`

然后更新：

- `isPlaying = true`
- `isPaused = false`

#### 情况 B：从头开始播放

如果不是暂停恢复，而是重新播放：

1. 先 `window.speechSynthesis.cancel()`，确保清空之前队列
2. 调用 `splitIntoSentences(text)` 生成句子数组
3. 保存到 `sentencesRef.current`
4. 设置播放状态
5. 从第 0 句开始调用 `speakSentence(sentences, 0)`

### 5.2 暂停

`handlePause()` 很简单，直接调用：

- `window.speechSynthesis.pause()`

然后切换页面状态：

- `isPlaying = false`
- `isPaused = true`

### 5.3 停止

`handleStop()` 会执行：

- `window.speechSynthesis.cancel()`

然后重置状态：

- `isPlaying = false`
- `isPaused = false`
- `currentSentenceIndex = -1`
- `currentIndexRef.current = 0`

`cancel()` 的作用是终止当前发声并清空队列，这也是重新播放前先调用它的原因。

## 6. 当前句高亮是怎么做的

高亮逻辑不在 TTS API 里，而是在 React 渲染层完成。

### 6.1 播放时更新当前句索引

在 `utterance.onstart` 里：

- `setCurrentSentenceIndex(index)`

这表示当前第 `index` 句已经开始朗读。

### 6.2 渲染时按索引加样式

`renderedText()` 会再次把全文拆句，然后逐个渲染成 `<span>`。

如果某个句子的索引等于 `currentSentenceIndex`，就加上高亮样式：

- `bg-yellow-200`
- `text-yellow-900`
- `rounded px-0.5`

因此页面上的高亮跟 TTS 进度是通过“句子索引”关联起来的。

## 7. 状态与 Ref 各自负责什么

这个组件里同时用了 `state` 和 `ref`。

### 7.1 React state

用于驱动 UI：

- `text`：提取出来的全文
- `loading`：是否正在上传/提取
- `error`：错误信息
- `fileName`：当前文件名
- `voices`：可选声音列表
- `selectedVoiceIndex`：当前声音
- `rate`：语速
- `isPlaying`：是否朗读中
- `isPaused`：是否暂停
- `currentSentenceIndex`：当前高亮句子

### 7.2 Ref

用于保存不一定要触发重渲染的运行时对象：

- `utteranceRef`：当前 utterance 实例
- `sentencesRef`：当前拆句结果
- `currentIndexRef`：当前播放到哪一句
- `fileInputRef`：文件选择框 DOM
- `readerRef`：阅读区域 DOM

这里真正被 UI 使用的是 state，ref 更偏向运行时缓存。

## 8. 为什么这个实现能支持中文

严格来说，项目并不是“自己实现了中文发音模型”，而是：

1. 优先选择系统里语言标记为 `zh` 或 `cmn` 的声音
2. 如果存在中文语音包，就用这些声音来朗读
3. 如果不存在，就退回其它可用声音

所以中文支持的质量依赖：

- 用户系统是否安装了中文语音
- 浏览器是否暴露这些 voice 给 `speechSynthesis`

## 9. 现有实现的边界与限制

### 9.1 没有服务端音频文件输出

当前方案只能在浏览器里直接播报，不能：

- 导出 mp3
- 返回 wav
- 做服务端缓存音频
- 在无浏览器环境下朗读

如果以后要支持“下载音频”，就需要引入真正的服务端 TTS 服务或本地语音合成引擎。

### 9.2 语音质量不可控

声音来自操作系统和浏览器，项目本身不能保证：

- 音色一致
- 所有设备都有中文声音
- 各浏览器表现完全一致

### 9.3 句子切分规则比较简单

当前切句只按基础标点分割。对于以下场景可能不够精细：

- 缩写
- 数字和小数点
- PDF 提取后格式混乱的文本
- 很长段落里没有明显标点的内容

### 9.4 PDF 只做文本提取，不做 OCR

`pdf-parse` 适合“文本型 PDF”。如果 PDF 本质上是扫描图片，当前接口通常提不出有效文本。

## 10. 用一段伪代码概括

```ts
upload file
  -> POST /api/extract
  -> server extracts text
  -> client receives text
  -> split text into sentences
  -> create utterance for sentence 0
  -> onstart: highlight current sentence
  -> onend: speak next sentence
  -> pause/resume/cancel through speechSynthesis
```

## 11. 一句话总结

这个项目的 TTS 是“浏览器原生语音合成 + 前端逐句调度 + React 状态高亮”，后端只负责把 PDF/TXT 转成可朗读文本，并没有参与真正的语音生成。