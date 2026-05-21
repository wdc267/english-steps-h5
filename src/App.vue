<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import lessons from './data/data.json'

const STORAGE_KEY = 'englishsteps-h5-progress'

const partOfSpeechNames = {
  n: '名词',
  v: '动词',
  adv: '副词',
  adj: '形容词',
  pron: '代词',
  prep: '介词',
  int: '感叹词',
  conj: '连词',
  'possessive adjective': '物主形容词',
}

const safeLessons = lessons.map((lesson) => ({
  ...lesson,
  words: Array.isArray(lesson.words) ? lesson.words : [],
}))

const savedProgress = loadProgress()
const currentLessonIndex = ref(clamp(savedProgress.lessonIndex ?? 0, 0, safeLessons.length - 1))
const currentWordIndex = ref(
  clamp(savedProgress.wordIndex ?? 0, 0, (safeLessons[currentLessonIndex.value]?.words.length ?? 1) - 1),
)
const learnedMap = ref(savedProgress.learnedMap ?? {})
const showAnswer = ref(false)
const showLessonPicker = ref(false)
const isDictating = ref(false)
const dictationCountdown = ref(10)
const audioStatus = ref('')
const audioRef = ref(null)

let dictationTimer = null
let countdownTimer = null

const currentLesson = computed(() => safeLessons[currentLessonIndex.value] ?? { words: [] })
const currentLessonWords = computed(() => currentLesson.value.words ?? [])
const currentWord = computed(() => currentLessonWords.value[currentWordIndex.value] ?? null)
const totalLessons = computed(() => safeLessons.length)
const totalWords = computed(() => safeLessons.reduce((sum, lesson) => sum + lesson.words.length, 0))
const learnedWords = computed(() => Object.keys(learnedMap.value).length)
const progressPercent = computed(() => {
  if (!totalWords.value) return 0
  return Math.round((learnedWords.value / totalWords.value) * 100)
})
const lessonProgressText = computed(() => {
  if (!currentLessonWords.value.length) return '0 / 0'
  return `${currentWordIndex.value + 1} / ${currentLessonWords.value.length}`
})
const lessonTitle = computed(() => {
  const chapter = currentLesson.value.chapter ?? 'Lesson'
  const name = currentLesson.value.chapterName ? ` · ${currentLesson.value.chapterName}` : ''
  return `${chapter}${name}`
})
const partOfSpeechText = computed(() => {
  const raw = currentWord.value?.partOfSpeech ?? ''
  const normalized = raw.replace('.', '').trim()
  const chinese = partOfSpeechNames[normalized] ?? partOfSpeechNames[raw.trim()] ?? '词性'
  return raw ? `${raw}（${chinese}）` : chinese
})

watch(
  [currentLessonIndex, currentWordIndex, learnedMap],
  () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lessonIndex: currentLessonIndex.value,
        wordIndex: currentWordIndex.value,
        learnedMap: learnedMap.value,
      }),
    )
  },
  { deep: true },
)

watch(currentLessonIndex, () => {
  currentWordIndex.value = clamp(currentWordIndex.value, 0, currentLessonWords.value.length - 1)
  showAnswer.value = false
})

watch(currentWordIndex, () => {
  showAnswer.value = false
})

onBeforeUnmount(() => {
  stopDictation()
})

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

function clamp(value, min, max) {
  if (max < min) return 0
  return Math.min(Math.max(value, min), max)
}

function wordKey(lessonIndex, wordIndex) {
  return `${lessonIndex}-${wordIndex}`
}

function markCurrentLearned() {
  if (!currentWord.value) return
  learnedMap.value = {
    ...learnedMap.value,
    [wordKey(currentLessonIndex.value, currentWordIndex.value)]: true,
  }
}

function selectLesson(index) {
  currentLessonIndex.value = index
  currentWordIndex.value = 0
  showLessonPicker.value = false
  stopDictation()
}

function selectWord(index) {
  currentWordIndex.value = index
  markCurrentLearned()
}

function previousWord() {
  if (!currentLessonWords.value.length) return
  currentWordIndex.value =
    currentWordIndex.value === 0 ? currentLessonWords.value.length - 1 : currentWordIndex.value - 1
  markCurrentLearned()
}

function nextWord() {
  if (!currentLessonWords.value.length) return
  currentWordIndex.value =
    currentWordIndex.value === currentLessonWords.value.length - 1 ? 0 : currentWordIndex.value + 1
  markCurrentLearned()
}

function toggleAnswer() {
  showAnswer.value = !showAnswer.value
  if (showAnswer.value) markCurrentLearned()
}

function audioUrl(word) {
  return `/tts?lan=en&text=${encodeURIComponent(word)}&spd=3`
}

async function playCurrentWord() {
  if (!currentWord.value) return
  markCurrentLearned()
  audioStatus.value = '正在朗读...'
  await nextTick()
  const audio = audioRef.value
  if (!audio) {
    speakWithBrowser(currentWord.value.word)
    return
  }
  audio.src = audioUrl(currentWord.value.word)
  audio.currentTime = 0
  audio.onended = () => {
    audioStatus.value = ''
  }
  audio.onerror = () => {
    speakWithBrowser(currentWord.value.word)
  }

  try {
    await audio.play()
  } catch {
    speakWithBrowser(currentWord.value.word)
  }
}

function speakWithBrowser(word) {
  if (!('speechSynthesis' in window)) {
    audioStatus.value = '朗读失败，请检查网络'
    return
  }

  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(word)
  utterance.lang = 'en-US'
  utterance.rate = 0.85
  utterance.pitch = 1.05
  utterance.onend = () => {
    audioStatus.value = ''
  }
  utterance.onerror = () => {
    audioStatus.value = '朗读失败，请检查网络'
  }
  audioStatus.value = '使用浏览器朗读'
  window.speechSynthesis.speak(utterance)
}

function toggleDictation() {
  if (isDictating.value) {
    stopDictation()
    return
  }
  startDictation()
}

function startDictation() {
  if (!currentLessonWords.value.length) return
  isDictating.value = true
  showAnswer.value = false
  runDictationStep()
  countdownTimer = window.setInterval(() => {
    dictationCountdown.value = dictationCountdown.value <= 1 ? 10 : dictationCountdown.value - 1
  }, 1000)
  dictationTimer = window.setInterval(() => {
    nextWord()
    showAnswer.value = false
    dictationCountdown.value = 10
    runDictationStep()
  }, 10000)
}

function runDictationStep() {
  playCurrentWord()
}

function stopDictation() {
  isDictating.value = false
  dictationCountdown.value = 10
  window.speechSynthesis?.cancel()
  if (dictationTimer) window.clearInterval(dictationTimer)
  if (countdownTimer) window.clearInterval(countdownTimer)
  dictationTimer = null
  countdownTimer = null
}
</script>

<template>
  <main class="app-shell">
    <audio ref="audioRef" preload="none"></audio>

    <section class="top-panel">
      <div class="brand">
        <span class="brand-mark">ABC</span>
        <div>
          <p class="eyebrow">当前教材</p>
          <h1>新概念英语第一册</h1>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <span>总课时</span>
          <strong>{{ totalLessons }}</strong>
        </div>
        <div class="stat-card">
          <span>总单词</span>
          <strong>{{ totalWords }}</strong>
        </div>
        <div class="stat-card">
          <span>已学习</span>
          <strong>{{ learnedWords }}</strong>
        </div>
      </div>

      <div class="progress-card">
        <div class="progress-copy">
          <span>学习进度</span>
          <strong>{{ progressPercent }}%</strong>
        </div>
        <div class="progress-track">
          <span :style="{ width: `${progressPercent}%` }"></span>
        </div>
      </div>
    </section>

    <section class="lesson-bar">
      <div>
        <span class="section-label">当前课时</span>
        <h2>{{ lessonTitle }}</h2>
      </div>
      <button class="ghost-button" type="button" @click="showLessonPicker = true">切换课程</button>
    </section>

    <section class="word-stage" v-if="currentWord">
      <div class="cloud one"></div>
      <div class="cloud two"></div>

      <div class="word-count">{{ lessonProgressText }}</div>

      <article class="word-card">
        <div class="word-card-top">
          <span class="speech-tag">{{ partOfSpeechText }}</span>
          <button class="round-button" type="button" aria-label="朗读单词" @click="playCurrentWord">
            ▶
          </button>
        </div>

        <h3>{{ currentWord.word }}</h3>
        <p class="pronunciation">{{ currentWord.pronunciation || '暂无音标' }}</p>
        <p class="audio-status" v-if="audioStatus">{{ audioStatus }}</p>

        <div class="answer-box" :class="{ visible: showAnswer }">
          <span>{{ showAnswer ? currentWord.meaning : '点击下方按钮查看中文意思' }}</span>
        </div>

        <div class="actions">
          <button type="button" class="secondary-button" @click="previousWord">上一个</button>
          <button type="button" class="primary-button" @click="toggleAnswer">
            {{ showAnswer ? '藏起答案' : '查看答案' }}
          </button>
          <button type="button" class="secondary-button" @click="nextWord">下一个</button>
        </div>

        <button class="dictation-button" type="button" @click="toggleDictation">
          {{ isDictating ? `停止听写 · ${dictationCountdown}s` : '开始听写' }}
        </button>
      </article>
    </section>

    <section class="word-list">
      <div class="list-title">
        <span class="section-label">本课单词</span>
        <strong>{{ currentLessonWords.length }} 个</strong>
      </div>

      <div class="word-chips">
        <button
          v-for="(word, index) in currentLessonWords"
          :key="wordKey(currentLessonIndex, index)"
          type="button"
          class="word-chip"
          :class="{
            active: index === currentWordIndex,
            learned: learnedMap[wordKey(currentLessonIndex, index)],
          }"
          @click="selectWord(index)"
        >
          <span>{{ word.word }}</span>
          <small>{{ word.partOfSpeech }}</small>
        </button>
      </div>
    </section>

    <div v-if="showLessonPicker" class="modal-backdrop" @click.self="showLessonPicker = false">
      <section class="lesson-modal">
        <div class="modal-title">
          <h2>选择课程</h2>
          <button type="button" aria-label="关闭" @click="showLessonPicker = false">×</button>
        </div>
        <div class="lesson-list">
          <button
            v-for="(lesson, index) in safeLessons"
            :key="lesson.chapter"
            type="button"
            :class="{ active: index === currentLessonIndex }"
            @click="selectLesson(index)"
          >
            <span>{{ lesson.chapter }}</span>
            <strong>{{ lesson.chapterName }}</strong>
            <small>{{ lesson.words.length }} 个单词</small>
          </button>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
:global(*) {
  box-sizing: border-box;
}

:global(body) {
  margin: 0;
  min-width: 320px;
  color: #284150;
  background:
    radial-gradient(circle at 15% 8%, rgba(255, 216, 93, 0.36), transparent 24%),
    radial-gradient(circle at 84% 16%, rgba(104, 197, 255, 0.28), transparent 26%),
    linear-gradient(180deg, #f5fbff 0%, #fff7ec 100%);
  font-family:
    Inter, "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
    sans-serif;
}

button {
  font: inherit;
}

.app-shell {
  width: min(100%, 760px);
  min-height: 100vh;
  margin: 0 auto;
  padding: 18px 16px 28px;
}

.top-panel {
  padding: 18px;
  border: 2px solid rgba(255, 181, 86, 0.46);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.82);
  box-shadow: 0 18px 42px rgba(80, 121, 150, 0.13);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-mark {
  display: grid;
  width: 58px;
  height: 58px;
  place-items: center;
  border-radius: 18px;
  color: #ffffff;
  background: linear-gradient(135deg, #ff8a80, #ffbd59);
  font-size: 17px;
  font-weight: 900;
  letter-spacing: 0;
  box-shadow: 0 10px 18px rgba(255, 138, 128, 0.28);
}

.eyebrow,
.section-label,
.stat-card span,
.progress-copy span,
.word-count,
.list-title strong {
  color: #6d8390;
  font-size: 13px;
  font-weight: 700;
}

h1,
h2,
h3,
p {
  margin: 0;
}

h1 {
  margin-top: 4px;
  color: #263f4e;
  font-size: 23px;
  line-height: 1.2;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-top: 16px;
}

.stat-card {
  min-height: 74px;
  padding: 12px;
  border: 1px solid rgba(119, 179, 202, 0.28);
  border-radius: 18px;
  background: #f7fcff;
}

.stat-card strong {
  display: block;
  margin-top: 7px;
  color: #ff7a5f;
  font-size: 25px;
  line-height: 1;
}

.progress-card {
  margin-top: 14px;
  padding: 12px;
  border-radius: 18px;
  background: #fff6dc;
}

.progress-copy {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.progress-copy strong {
  color: #219c86;
  font-size: 18px;
}

.progress-track {
  height: 12px;
  margin-top: 10px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.78);
}

.progress-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #41c9a9, #ffd54f);
  transition: width 0.2s ease;
}

.lesson-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin: 18px 0 14px;
}

.lesson-bar h2 {
  margin-top: 4px;
  color: #263f4e;
  font-size: 19px;
  line-height: 1.35;
}

.ghost-button,
.secondary-button,
.primary-button,
.dictation-button,
.word-chip,
.lesson-list button {
  border: 0;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    background 0.18s ease;
}

.ghost-button {
  flex: 0 0 auto;
  min-height: 42px;
  padding: 0 14px;
  border-radius: 999px;
  color: #236c89;
  background: #dff5ff;
  font-weight: 800;
}

.word-stage {
  position: relative;
  padding: 12px 0 18px;
}

.cloud {
  position: absolute;
  z-index: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
}

.cloud::before,
.cloud::after {
  position: absolute;
  content: "";
  border-radius: inherit;
  background: inherit;
}

.cloud.one {
  top: 6px;
  left: 8px;
  width: 82px;
  height: 26px;
}

.cloud.one::before {
  left: 12px;
  bottom: 7px;
  width: 28px;
  height: 28px;
}

.cloud.one::after {
  right: 14px;
  bottom: 5px;
  width: 34px;
  height: 34px;
}

.cloud.two {
  right: 10px;
  bottom: 22px;
  width: 74px;
  height: 22px;
}

.cloud.two::before {
  left: 14px;
  bottom: 5px;
  width: 25px;
  height: 25px;
}

.cloud.two::after {
  right: 13px;
  bottom: 4px;
  width: 29px;
  height: 29px;
}

.word-count {
  position: relative;
  z-index: 1;
  width: fit-content;
  margin: 0 auto 10px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.74);
}

.word-card {
  position: relative;
  z-index: 1;
  padding: 20px;
  border: 2px solid rgba(119, 179, 202, 0.25);
  border-radius: 28px;
  background: linear-gradient(180deg, #ffffff, #f5fcff);
  box-shadow: 0 20px 40px rgba(80, 121, 150, 0.16);
}

.word-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.speech-tag {
  max-width: calc(100% - 60px);
  padding: 8px 12px;
  overflow-wrap: anywhere;
  border-radius: 999px;
  color: #43606e;
  background: #e8f7ee;
  font-size: 13px;
  font-weight: 800;
}

.round-button {
  display: grid;
  width: 48px;
  height: 48px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  color: #ffffff;
  background: #ff8a80;
  box-shadow: 0 10px 18px rgba(255, 138, 128, 0.28);
  cursor: pointer;
}

.word-card h3 {
  margin-top: 24px;
  color: #203947;
  font-size: 54px;
  line-height: 1;
  text-align: center;
  overflow-wrap: anywhere;
}

.pronunciation {
  min-height: 28px;
  margin-top: 12px;
  color: #5b7a89;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
}

.audio-status {
  min-height: 22px;
  margin-top: 6px;
  color: #ff7a5f;
  font-size: 13px;
  font-weight: 800;
  text-align: center;
}

.answer-box {
  display: grid;
  min-height: 70px;
  margin-top: 18px;
  padding: 14px;
  place-items: center;
  border: 2px dashed #ffd166;
  border-radius: 20px;
  color: #8296a1;
  background: #fffaf0;
  font-size: 16px;
  font-weight: 800;
  line-height: 1.5;
  text-align: center;
}

.answer-box.visible {
  color: #283f4d;
  background: #fff3c4;
}

.actions {
  display: grid;
  grid-template-columns: 1fr 1.25fr 1fr;
  gap: 10px;
  margin-top: 16px;
}

.secondary-button,
.primary-button,
.dictation-button {
  min-height: 48px;
  border-radius: 16px;
  font-weight: 900;
}

.secondary-button {
  color: #236c89;
  background: #dff5ff;
}

.primary-button {
  color: #ffffff;
  background: linear-gradient(135deg, #41c9a9, #20a887);
  box-shadow: 0 10px 18px rgba(32, 168, 135, 0.24);
}

.dictation-button {
  width: 100%;
  margin-top: 12px;
  color: #71470f;
  background: #ffd76f;
  box-shadow: 0 10px 18px rgba(255, 184, 65, 0.24);
}

.word-list {
  margin-top: 4px;
}

.list-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.word-chips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.word-chip {
  min-height: 58px;
  padding: 10px 12px;
  border: 2px solid transparent;
  border-radius: 18px;
  color: #375464;
  background: rgba(255, 255, 255, 0.82);
  text-align: left;
}

.word-chip span,
.word-chip small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.word-chip span {
  font-size: 16px;
  font-weight: 900;
}

.word-chip small {
  margin-top: 4px;
  color: #77909c;
  font-weight: 700;
}

.word-chip.active {
  border-color: #ffb44f;
  background: #fff2cf;
}

.word-chip.learned span::after {
  content: " 已学";
  color: #20a887;
  font-size: 12px;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  padding: 18px;
  place-items: end center;
  background: rgba(38, 63, 78, 0.38);
}

.lesson-modal {
  width: min(100%, 720px);
  max-height: min(76vh, 560px);
  overflow: hidden;
  border-radius: 24px 24px 18px 18px;
  background: #ffffff;
  box-shadow: 0 24px 60px rgba(25, 51, 68, 0.26);
}

.modal-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid #edf3f6;
}

.modal-title h2 {
  font-size: 20px;
}

.modal-title button {
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  color: #466575;
  background: #edf7fb;
  font-size: 24px;
  cursor: pointer;
}

.lesson-list {
  display: grid;
  gap: 10px;
  max-height: calc(min(76vh, 560px) - 72px);
  padding: 14px;
  overflow-y: auto;
}

.lesson-list button {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 10px;
  align-items: center;
  min-height: 60px;
  padding: 12px;
  border: 2px solid transparent;
  border-radius: 18px;
  color: #284150;
  background: #f7fbfd;
  text-align: left;
}

.lesson-list button.active {
  border-color: #41c9a9;
  background: #e9fbf5;
}

.lesson-list span {
  color: #ff7a5f;
  font-weight: 900;
}

.lesson-list strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lesson-list small {
  color: #6d8390;
  font-weight: 800;
}

button:active {
  transform: scale(0.98);
}

@media (hover: hover) {
  .ghost-button:hover,
  .secondary-button:hover,
  .primary-button:hover,
  .dictation-button:hover,
  .word-chip:hover,
  .lesson-list button:hover {
    transform: translateY(-1px);
  }
}

@media (max-width: 520px) {
  .app-shell {
    padding: 10px 12px 18px;
  }

  .top-panel,
  .word-card {
    border-radius: 20px;
  }

  .top-panel {
    padding: 12px;
  }

  .brand {
    gap: 10px;
  }

  .brand-mark {
    width: 48px;
    height: 48px;
    border-radius: 15px;
    font-size: 15px;
  }

  .eyebrow,
  .section-label,
  .stat-card span,
  .progress-copy span,
  .word-count,
  .list-title strong {
    font-size: 12px;
  }

  h1 {
    font-size: 19px;
  }

  .stats-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 11px;
  }

  .stat-card {
    min-height: 54px;
    padding: 8px;
    border-radius: 14px;
  }

  .stat-card strong {
    margin-top: 5px;
    font-size: 21px;
  }

  .progress-card {
    margin-top: 10px;
    padding: 10px 12px;
    border-radius: 15px;
  }

  .progress-copy strong {
    font-size: 16px;
  }

  .progress-track {
    height: 10px;
    margin-top: 8px;
  }

  .lesson-bar {
    align-items: flex-start;
    gap: 10px;
    margin: 14px 0 8px;
  }

  .lesson-bar h2 {
    font-size: 17px;
  }

  .ghost-button {
    min-height: 38px;
    padding: 0 12px;
    font-size: 14px;
  }

  .word-stage {
    padding: 6px 0 10px;
  }

  .cloud.one,
  .cloud.two {
    display: none;
  }

  .word-count {
    margin-bottom: 6px;
    padding: 4px 10px;
  }

  .word-card {
    padding: 14px;
  }

  .speech-tag {
    padding: 6px 10px;
    font-size: 12px;
  }

  .round-button {
    width: 42px;
    height: 42px;
  }

  .word-card h3 {
    margin-top: 16px;
    font-size: 40px;
  }

  .pronunciation {
    min-height: 24px;
    margin-top: 8px;
    font-size: 16px;
  }

  .answer-box {
    min-height: 56px;
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 16px;
    font-size: 15px;
  }

  .actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-top: 12px;
  }

  .secondary-button,
  .primary-button,
  .dictation-button {
    min-height: 42px;
    border-radius: 14px;
    font-size: 15px;
  }

  .primary-button {
    order: -1;
    grid-column: 1 / -1;
  }

  .dictation-button {
    margin-top: 10px;
  }

  .word-list {
    margin-top: 0;
  }

  .list-title {
    margin-bottom: 8px;
  }

  .word-chips {
    display: flex;
    gap: 8px;
    margin: 0 -12px;
    padding: 0 12px 2px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
  }

  .word-chip {
    flex: 0 0 42%;
    min-height: 48px;
    padding: 8px 10px;
    border-radius: 14px;
    scroll-snap-align: start;
  }

  .word-chip span {
    font-size: 15px;
  }

  .word-chip small {
    margin-top: 2px;
    font-size: 12px;
  }

  .lesson-list button {
    grid-template-columns: 1fr;
  }

  .lesson-list strong {
    white-space: normal;
  }
}
</style>
