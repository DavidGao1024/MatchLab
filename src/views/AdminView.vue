<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { useAppStore } from '../stores/app'

const BASE = import.meta.env.BASE_URL
const auth = useAuthStore()
const app = useAppStore()
const zh = computed(() => app.lang === 'zh')

type Tab = 'overview' | 'users' | 'codes'
const tab = ref<Tab>('overview')
const loading = ref(false)
const error = ref<string | null>(null)

interface Stats { users: number; sessions: number; codesTotal: number; codesUsed: number; dataRows: number }
interface UserRow { id: number; username: string; isAdmin: boolean; createdAt: string; updatedAt: string | null; subscriptions: number; favorites: number }
interface CodeRow { code: string; used: boolean; usedBy: string | null; usedAt: string | null; createdAt: string }

const stats = ref<Stats | null>(null)
const users = ref<UserRow[]>([])
const codes = ref<CodeRow[]>([])
const codesUsed = ref(0)

const genCount = ref(5)
const genBusy = ref(false)
const newCodes = ref<string[]>([])

const allowed = computed(() => auth.backendAvailable && !!auth.user && auth.isAdmin)

function fmtDate(iso: string | null): string {
  return iso ? iso.slice(0, 16).replace('T', ' ') : '—'
}

async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  error.value = null
  try {
    const res = await fetch(`${BASE}api/admin/${path}`, init)
    const data = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (res.status === 401) {
      // 会话过期：清登录态，App 监听后弹回登录页
      auth.handleUnauthorized()
      return null
    }
    if (!res.ok) {
      error.value = data.error || (zh.value ? '加载失败' : 'Failed to load')
      return null
    }
    return data
  } catch {
    error.value = zh.value ? '网络错误' : 'Network error'
    return null
  }
}

async function loadTab(t: Tab) {
  tab.value = t
  newCodes.value = []
  loading.value = true
  try {
    if (t === 'overview') stats.value = await api<Stats>('stats')
    else if (t === 'users') {
      const d = await api<{ users: UserRow[] }>('users')
      if (d) users.value = d.users
    } else {
      const d = await api<{ codes: CodeRow[]; used: number }>('codes')
      if (d) { codes.value = d.codes; codesUsed.value = d.used }
    }
  } finally {
    loading.value = false
  }
}

async function generate() {
  if (genBusy.value) return
  const n = Number(genCount.value)
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    error.value = zh.value ? '数量须为 1–100 的整数' : 'Count must be an integer 1–100'
    return
  }
  genBusy.value = true
  try {
    const d = await api<{ codes: string[] }>('codes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ count: n }),
    })
    if (d) {
      newCodes.value = d.codes
      await loadTab('codes') // 刷新列表（保持 codes 页签）
      newCodes.value = d.codes // loadTab 会清，重新亮出本次新码
    }
  } finally {
    genBusy.value = false
  }
}

onMounted(() => { if (allowed.value) void loadTab('overview') })
</script>

<template>
  <div class="flex-1 py-6 md:py-10">
    <!-- 门禁：后端不可用 / 未登录 / 非管理员 -->
    <div v-if="!allowed" class="max-w-sm mx-auto rounded-xl border border-white/10 bg-[#11162a]/80 p-6 text-center">
      <h1 class="font-cond text-lg text-white mb-2">{{ zh ? '管理后台' : 'Admin' }}</h1>
      <p class="text-xs text-slate-400 leading-relaxed">
        <template v-if="!auth.backendAvailable">{{ zh ? '当前线路不支持账号功能。' : 'Accounts unavailable on this mirror.' }}</template>
        <template v-else-if="!auth.user">{{ zh ? '请先登录管理员账号。' : 'Please sign in with an admin account.' }}</template>
        <template v-else>{{ zh ? '此账号无管理员权限。' : 'This account is not an admin.' }}</template>
      </p>
      <router-link to="/login" class="inline-block mt-4 text-xs text-emerald-400 hover:text-emerald-300">{{ zh ? '去登录 →' : 'Sign in →' }}</router-link>
    </div>

    <template v-else>
      <div class="flex items-center gap-3 mb-5">
        <h1 class="font-cond text-xl text-white">{{ zh ? '管理后台' : 'Admin Console' }}</h1>
        <span class="text-[11px] text-slate-500">{{ auth.user }}</span>
      </div>

      <!-- 页签 -->
      <div class="flex gap-1 mb-5 rounded-lg bg-black/30 p-1 w-fit">
        <button
          v-for="t in (['overview', 'users', 'codes'] as const)"
          :key="t"
          type="button"
          class="text-xs px-4 py-1.5 rounded-md transition-colors"
          :class="tab === t ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'"
          @click="loadTab(t)"
        >
          {{ t === 'overview' ? (zh ? '概览' : 'Overview') : t === 'users' ? (zh ? '用户' : 'Users') : (zh ? '邀请码' : 'Invite codes') }}
        </button>
      </div>

      <p v-if="error" class="text-xs text-red-400 mb-3" role="alert">{{ error }}</p>
      <p v-if="loading" class="text-xs text-slate-500 mb-3">{{ zh ? '加载中…' : 'Loading…' }}</p>

      <!-- 概览 -->
      <div v-if="tab === 'overview' && stats" class="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div v-for="card in [
          { label: zh ? '用户' : 'Users', value: stats.users },
          { label: zh ? '活跃会话' : 'Sessions', value: stats.sessions },
          { label: zh ? '邀请码已用/总数' : 'Codes used/total', value: `${stats.codesUsed}/${stats.codesTotal}` },
          { label: zh ? '云端数据行' : 'Data rows', value: stats.dataRows },
        ]" :key="card.label" class="rounded-lg border border-white/10 bg-[#11162a]/60 p-4">
          <div class="text-[11px] text-slate-400">{{ card.label }}</div>
          <div class="font-score text-2xl text-white mt-1">{{ card.value }}</div>
        </div>
      </div>

      <!-- 用户 -->
      <div v-if="tab === 'users'" class="overflow-x-auto rounded-lg border border-white/10">
        <table class="w-full text-xs">
          <thead class="bg-black/30 text-slate-400">
            <tr>
              <th class="text-left px-3 py-2">ID</th>
              <th class="text-left px-3 py-2">{{ zh ? '用户名' : 'Username' }}</th>
              <th class="text-left px-3 py-2">{{ zh ? '注册时间' : 'Registered' }}</th>
              <th class="text-right px-3 py-2">{{ zh ? '订阅' : 'Subs' }}</th>
              <th class="text-right px-3 py-2">{{ zh ? '收藏' : 'Favs' }}</th>
              <th class="text-left px-3 py-2">{{ zh ? '最后同步' : 'Last sync' }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in users" :key="u.id" class="border-t border-white/5 text-slate-300">
              <td class="px-3 py-2 font-mono-d">{{ u.id }}</td>
              <td class="px-3 py-2">
                {{ u.username }}
                <span v-if="u.isAdmin" class="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">{{ zh ? '管理员' : 'admin' }}</span>
              </td>
              <td class="px-3 py-2 font-mono-d">{{ fmtDate(u.createdAt) }}</td>
              <td class="px-3 py-2 text-right font-mono-d">{{ u.subscriptions }}</td>
              <td class="px-3 py-2 text-right font-mono-d">{{ u.favorites }}</td>
              <td class="px-3 py-2 font-mono-d">{{ fmtDate(u.updatedAt) }}</td>
            </tr>
            <tr v-if="!users.length && !loading"><td colspan="6" class="px-3 py-4 text-center text-slate-500">{{ zh ? '暂无用户' : 'No users yet' }}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- 邀请码 -->
      <div v-if="tab === 'codes'">
        <div class="flex flex-wrap items-center gap-2 mb-4">
          <label class="text-xs text-slate-400">{{ zh ? '生成数量' : 'Count' }}</label>
          <input
            v-model.number="genCount"
            type="number"
            min="1"
            max="100"
            class="w-20 rounded border border-white/15 bg-black/30 px-2 py-1.5 text-sm text-white outline-none focus:border-emerald-400/60"
          />
          <button
            type="button"
            :disabled="genBusy"
            class="text-xs rounded bg-emerald-500/90 hover:bg-emerald-400 disabled:opacity-50 text-black font-medium px-4 py-1.5 transition-colors"
            @click="generate"
          >
            {{ genBusy ? (zh ? '生成中…' : 'Generating…') : (zh ? '生成新邀请码' : 'Generate codes') }}
          </button>
          <span class="text-[11px] text-slate-500">{{ zh ? `已用 ${codesUsed} / 共 ${codes.length}` : `${codesUsed} used / ${codes.length} total` }}</span>
        </div>

        <!-- 本次新码高亮 -->
        <div v-if="newCodes.length" class="mb-4 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3">
          <div class="text-[11px] text-emerald-300 mb-1.5">{{ zh ? '本次新生成（请复制分发）：' : 'Newly generated (copy & distribute):' }}</div>
          <div class="flex flex-wrap gap-1.5">
            <code v-for="c in newCodes" :key="c" class="font-mono-d text-xs text-white bg-black/30 rounded px-2 py-1">{{ c }}</code>
          </div>
        </div>

        <div class="overflow-x-auto rounded-lg border border-white/10">
          <table class="w-full text-xs">
            <thead class="bg-black/30 text-slate-400">
              <tr>
                <th class="text-left px-3 py-2">{{ zh ? '邀请码' : 'Code' }}</th>
                <th class="text-left px-3 py-2">{{ zh ? '状态' : 'Status' }}</th>
                <th class="text-left px-3 py-2">{{ zh ? '使用人' : 'Used by' }}</th>
                <th class="text-left px-3 py-2">{{ zh ? '使用时间' : 'Used at' }}</th>
                <th class="text-left px-3 py-2">{{ zh ? '创建时间' : 'Created' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in codes" :key="c.code" class="border-t border-white/5 text-slate-300">
                <td class="px-3 py-2 font-mono-d text-white">{{ c.code }}</td>
                <td class="px-3 py-2">
                  <span v-if="c.used" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-400/15 text-slate-400 border border-white/10">{{ zh ? '已使用' : 'Used' }}</span>
                  <span v-else class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-400/15 text-emerald-300 border border-emerald-400/30">{{ zh ? '未使用' : 'Unused' }}</span>
                </td>
                <td class="px-3 py-2">{{ c.usedBy ?? '—' }}</td>
                <td class="px-3 py-2 font-mono-d">{{ fmtDate(c.usedAt) }}</td>
                <td class="px-3 py-2 font-mono-d">{{ fmtDate(c.createdAt) }}</td>
              </tr>
              <tr v-if="!codes.length && !loading"><td colspan="5" class="px-3 py-4 text-center text-slate-500">{{ zh ? '暂无邀请码' : 'No codes yet' }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
