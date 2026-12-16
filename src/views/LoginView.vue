<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore, readRemembered } from '../stores/auth'
import { useAppStore } from '../stores/app'
import { LEAGUE_SLUGS } from '../utils/constants'
import LeagueLogo from '../components/common/LeagueLogo.vue'

const auth = useAuthStore()
const app = useAppStore()
const router = useRouter()

const mode = ref<'login' | 'invite'>('login')
// 以前登录过 → 自动填好用户名/密码，用户自己点登录（总司令 2026-12-16，不做启动免登录）
const remembered = readRemembered()
const username = ref(remembered?.username ?? '')
const password = ref(remembered?.password ?? '')
const inviteCode = ref('')
const localError = ref<string | null>(null)

const zh = computed(() => app.lang === 'zh')
// 启动不免登录：未登录一律先落本页；以前登录过则凭据已自动填充，用户自己点登录（2026-12-16）

function switchMode(m: 'login' | 'invite') {
  mode.value = m
  localError.value = null
  auth.error = null
}

function validate(): boolean {
  localError.value = null
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username.value)) {
    localError.value = zh.value ? '用户名须为 3–20 位字母/数字/下划线/连字符' : 'Username: 3–20 letters, digits, _ or -'
    return false
  }
  if (password.value.length < 8) {
    localError.value = zh.value ? '密码至少 8 位' : 'Password must be at least 8 characters'
    return false
  }
  if (mode.value === 'invite' && !/^ML-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(inviteCode.value.trim())) {
    localError.value = zh.value ? '邀请码格式形如 ML-XXXX-XXXX' : 'Invite code looks like ML-XXXX-XXXX'
    return false
  }
  return true
}

async function submit() {
  if (auth.busy || !validate()) return
  const ok = mode.value === 'login'
    ? await auth.login(username.value, password.value)
    : await auth.register(username.value, password.value, inviteCode.value.trim())
  if (!ok) return
  // 总司令拍板（2026-12-15）：登录完一律进首页，不做回原页
  router.push('/')
}

// 线路探测失败（网络不佳）→ 手动重试探测；成功后本页响应式切回登录表单
const retrying = ref(false)
async function retryProbe() {
  if (retrying.value) return
  retrying.value = true
  try { await auth.retryProbe() } finally { retrying.value = false }
}
</script>

<template>
  <div class="relative flex-1 flex flex-col min-h-screen">
    <!-- 极简顶栏：字标 + 语言（登录页不挂全站页头，App.vue 按路由隐藏） -->
    <div class="flex items-center justify-between px-6 py-4 border-b border-white/10">
      <div class="font-score text-xl tracking-[0.14em] text-white flex items-center gap-2">
        <span
          class="w-2.5 h-2.5 rounded-full"
          :style="{ background: 'var(--league-color)', boxShadow: '0 0 12px var(--league-color)' }"
        ></span>
        MATCHLAB
      </div>
      <button
        type="button"
        class="text-[11px] font-mono-d border border-white/15 rounded-full px-2.5 py-1 text-slate-300 hover:text-white transition-colors"
        @click="app.toggleLang()"
      >
        {{ zh ? '中 / EN' : 'EN / 中' }}
      </button>
    </div>

    <div class="flex-1 flex flex-col items-center px-4 py-10 md:py-12">
      <div class="w-full max-w-sm rounded-2xl border border-white/10 bg-[#11162a]/80 p-6 backdrop-blur">
        <!-- 线路未确认（探测网络失败）：可重试，不放行 bypass（2026-12-16 fail-closed） -->
        <template v-if="!auth.backendAvailable && auth.probeFailed">
          <h1 class="font-cond text-lg text-white mb-2">{{ zh ? '网络不佳，未能确认线路' : 'Network issue — line unverified' }}</h1>
          <p class="text-xs text-slate-400 leading-relaxed">
            {{ zh ? '连接后端超时，暂不能确认登录服务。请检查网络后重试；为保护账号，未确认前不开放浏览。' : 'Backend connection timed out. Check your network and retry. Browsing stays locked until the line is verified.' }}
          </p>
          <button
            type="button"
            :disabled="retrying"
            class="mt-4 flex items-center gap-2 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 disabled:opacity-60 text-black text-xs font-medium px-4 py-2 transition-colors"
            @click="retryProbe"
          >
            <svg v-if="retrying" class="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.3"></circle><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>
            {{ retrying ? (zh ? '重试中…' : 'Retrying…') : (zh ? '重试' : 'Retry') }}
          </button>
        </template>

        <!-- 明确无后端（GH 镜像线路）：提示，无表单，可回公开首页 -->
        <template v-else-if="!auth.backendAvailable">
          <h1 class="font-cond text-lg text-white mb-2">{{ zh ? '当前线路暂不支持登录' : 'Sign-in unavailable on this mirror' }}</h1>
          <p class="text-xs text-slate-400 leading-relaxed">
            {{ zh ? '请通过主站地址访问以使用账号与云同步功能；本线路订阅/收藏仍保存在本机。' : 'Please use the main site for accounts and cloud sync. Subscriptions/favorites on this mirror stay on this device.' }}
          </p>
          <router-link to="/" class="inline-block mt-4 text-xs text-emerald-400 hover:text-emerald-300 transition-colors">← {{ zh ? '返回首页' : 'Back to home' }}</router-link>
        </template>

        <!-- 登录 / 邀请（能渲染到此即无有效会话，守卫已验真） -->
        <template v-else>
          <h1 class="font-cond text-lg text-white text-center">
            {{ mode === 'login' ? (zh ? '登录 MatchLab' : 'Sign in to MatchLab') : (zh ? '凭邀请加入' : 'Join by invitation') }}
          </h1>
          <p class="text-[11px] text-slate-500 text-center mt-1 mb-5">{{ zh ? '私密站点 · 凭邀请码加入' : 'Private site · invite code required' }}</p>

          <div class="flex gap-1 mb-5 rounded-lg bg-black/30 p-1">
            <button
              type="button"
              class="flex-1 text-xs py-2 rounded-md transition-colors"
              :class="mode === 'login' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'"
              @click="switchMode('login')"
            >{{ zh ? '登录' : 'Sign in' }}</button>
            <button
              type="button"
              class="flex-1 text-xs py-2 rounded-md transition-colors"
              :class="mode === 'invite' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'"
              @click="switchMode('invite')"
            >{{ zh ? '邀请' : 'Invite' }}</button>
          </div>

          <form class="space-y-4" @submit.prevent="submit">
            <label class="block">
              <span class="text-[11px] text-slate-400">{{ zh ? '用户名' : 'Username' }}</span>
              <input
                v-model="username"
                type="text"
                autocomplete="username"
                maxlength="20"
                class="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/60 transition-colors"
                :placeholder="zh ? '3–20 位字母/数字/_/-' : '3–20 letters, digits, _ or -'"
              />
            </label>
            <label class="block">
              <span class="text-[11px] text-slate-400">{{ zh ? '密码' : 'Password' }}</span>
              <input
                v-model="password"
                type="password"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                maxlength="128"
                class="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/60 transition-colors"
                :placeholder="zh ? '至少 8 位' : 'At least 8 characters'"
              />
            </label>
            <label v-if="mode === 'invite'" class="block">
              <span class="text-[11px] text-slate-400">{{ zh ? '邀请码' : 'Invite code' }}</span>
              <input
                v-model="inviteCode"
                type="text"
                maxlength="12"
                class="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white font-mono-d outline-none focus:border-emerald-400/60 transition-colors"
                placeholder="ML-XXXX-XXXX"
              />
              <span class="block text-[10px] text-slate-500 mt-1">{{ zh ? '邀请码向站长获取，一码一号，用后即失效' : 'Get an invite code from the owner. One code, one account.' }}</span>
            </label>

            <p v-if="localError || auth.error" class="text-xs text-red-400" role="alert">{{ localError || auth.error }}</p>

            <button
              type="submit"
              :disabled="auth.busy"
              class="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 disabled:opacity-60 text-black text-sm font-medium py-2 transition-colors"
            >
              <svg v-if="auth.busy" class="animate-spin" width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" opacity="0.3"></circle><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>
              {{ auth.busy ? (zh ? '请稍候…' : 'Please wait…') : mode === 'login' ? (zh ? '登录' : 'Sign in') : (zh ? '接受邀请并登录' : 'Accept invite & sign in') }}
            </button>
          </form>

          <p class="mt-4 text-[10px] text-slate-500 leading-relaxed text-center">
            {{ zh ? '账号用于跨设备同步订阅与收藏' : 'Syncs subscriptions & favorites across devices' }}<br />
            {{ zh ? '密码加盐哈希存储，不存明文' : 'Passwords salted & hashed, never plain text' }}
          </p>
        </template>
      </div>

      <!-- 七联赛徽标带：门面唯一的富元素，真徽标小图 -->
      <div class="flex items-center justify-center gap-4 mt-8 flex-wrap">
        <LeagueLogo v-for="slug in LEAGUE_SLUGS" :key="slug" :league="slug" :size="28" />
      </div>
      <div class="mt-4 text-xs tracking-[0.3em] text-slate-500">{{ zh ? '七大联赛 · 数据尽览' : 'SEVEN LEAGUES · ALL THE DATA' }}</div>
    </div>

    <div class="text-center text-[10px] text-slate-600 py-4 border-t border-white/10">
      {{ zh ? '数据来源 ESPN · 仅供个人学习欣赏' : 'Data from ESPN · For personal use only' }}
    </div>
  </div>
</template>
