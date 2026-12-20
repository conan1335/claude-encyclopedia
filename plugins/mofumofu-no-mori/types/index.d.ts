export type Mood = 'idle' | 'working' | 'happy' | 'oops'
export type Friend = { tasks: number; level: number }
export type ShelfFilter = 'all' | 'SSR' | 'SR' | 'N'
export type Shelf = { filter: ShelfFilter; page: number }
// The chat with the friend: waiting for a reply, and the note under the talk box.
export type Chatting = { isBusy: boolean; note: string | null }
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
      // The context meter (0-100) for the desktop app's card, and a counter bumped when the
      // animal or a nickname changes, so the desktop's drawings redraw.
      meter: number | null
      look: number
      // The Forest pane's friend shelf: which friends (all, or those with an SSR or SR form)
      // and which page of cards.
      shelf: Shelf
      chatting: Chatting
    }
  }
}
