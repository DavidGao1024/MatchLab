<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useAppStore } from '../stores/app'

const auth = useAuthStore()
const app = useAppStore()
const router = useRouter()

const mode = ref<'login' | 'register'>('login')
const username = ref('')
const password = ref('')
const inviteCode = ref('')
const localError = ref<string | null>(null)

const zh = computed(() => app.lang === 'zh')

function switchMode(m: 'login' | 'register') {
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
  if (mode.value === 'register' && !/^ML-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(inviteCode.value.trim())) {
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
  await auth.resolveMigrationIfAny()
  router.push('/')
}

async function doLogout() {
  await auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="flex-1 flex items-start justify-center py-10 md:py-16">
    <div class="w-full max-w-sm rounded-xl border border-white/10 bg-[#11162a]/80 p-6">
      <!-- 后端不可用（GH 线路直达此路由）：优雅提示，不出现表单 -->
      <template v-if="!auth.backendAvailable">
        <h1 class="font-cond text-lg text-white mb-2">{{ zh ? '当前线路暂不支持登录' : 'Sign-in unavailable on this mirror' }}</h1>
        <p class="text-xs text-slate-400 leading-relaxed">
          {{ zh ? '请通过主站地址访问以使用账号与云同步功能；本线路订阅/收藏仍保存在本机。' : 'Please use the main site for accounts and cloud sync. Subscriptions/favorites on this mirror stay on this device.' }}
        </p>
        <router-link to="/" class="inline-block mt-4 text-xs text-emerald-400 hover:text-emerald-300">← {{ zh ? '返回首页' : 'Back to home' }}</router-link>
      </template>

      <!-- 已登录直达：显示身份 + 退出 -->
      <template v-else-if="auth.user">
        <h1 class="font-cond text-lg text-white mb-2">{{ zh ? '已登录' : 'Signed in' }}</h1>
        <p class="text-sm text-slate-300 mb-4">{{ auth.user }}</p>
        <div class="flex gap-2">
          <router-link to="/" class="flex-1 text-center text-xs rounded border border-white/15 px-3 py-2 text-slate-300 hover:text-white">{{ zh ? '返回首页' : 'Home' }}</router-link>
          <button type="button" class="flex-1 text-xs rounded border border-white/15 px-3 py-2 text-slate-300 hover:text-white" @click="doLogout">
            {{ zh ? '退出登录' : 'Sign out' }}
          </button>
        </div>
      </template>

      <!-- 登录 / 注册表单 -->
      <template v-else>
        <div class="flex gap-1 mb-5 rounded-lg bg-black/30 p-1">
          <button
            type="button"
            class="flex-1 text-xs py-1.5 rounded-md transition-colors"
            :class="mode === 'login' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'"
            @click="switchMode('login')"
          >{{ zh ? '登录' : 'Sign in' }}</button>
          <button
            type="button"
            class="flex-1 text-xs py-1.5 rounded-md transition-colors"
            :class="mode === 'register' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'"
            @click="switchMode('register')"
          >{{ zh ? '注册' : 'Register' }}</button>
        </div>

        <form class="space-y-3" @submit.prevent="submit">
          <label class="block">
            <span class="text-[11px] text-slate-400">{{ zh ? '用户名' : 'Username' }}</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              maxlength="20"
              class="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/60"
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
              class="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/60"
              :placeholder="zh ? '至少 8 位' : 'At least 8 characters'"
            />
          </label>
          <label v-if="mode === 'register'" class="block">
            <span class="text-[11px] text-slate-400">{{ zh ? '邀请码' : 'Invite code' }}</span>
            <input
              v-model="inviteCode"
              type="text"
              maxlength="12"
              class="mt-1 w-full rounded border border-white/15 bg-black/30 px-3 py-2 text-sm text-white font-mono-d outline-none focus:border-emerald-400/60"
              placeholder="ML-XXXX-XXXX"
            />
          </label>

          <p v-if="localError || auth.error" class="text-xs text-red-400" role="alert">{{ localError || auth.error }}</p>

          <button
            type="submit"
            :disabled="auth.busy"
            class="w-full rounded bg-emerald-500/90 hover:bg-emerald-400 disabled:opacity-50 text-black text-sm font-medium py-2 transition-colors"
          >
            {{ auth.busy ? (zh ? '请稍候…' : 'Please wait…') : mode === 'login' ? (zh ? '登录' : 'Sign in') : (zh ? '注册并登录' : 'Register & sign in') }}
          </button>
        </form>

        <p class="mt-4 text-[11px] text-slate-500 leading-relaxed">
          {{ zh ? '注册需邀请码。账号用于跨设备同步订阅与收藏；密码加盐哈希存储，不存明文。' : 'Registration requires an invite code. Your account syncs subscriptions & favorites across devices. Passwords are stored salted & hashed, never in plain text.' }}
        </p>
      </template>
    </div>
  </div>
</template>
