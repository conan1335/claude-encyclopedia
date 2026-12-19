export type Mood = 'idle' | 'working' | 'happy' | 'oops'
export type Friend = { tasks: number; level: number }
// A bear helping with a subagent's task: `done` is 0 while it works, then when it finished.
export type Helper = { agentId: string; bear: number; task: string; doing: string; done: number; ok: boolean }

declare module 'claude-code' {
  interface PluginState {
    'mofumofu-no-mori': {
      companion: number
      mood: Mood
      rarity: number
      friend: Friend
      fortune: string | null
      partner: number
      activity: string | null
      helpers: Helper[]
      waiting: string | null
    }
  }
}
