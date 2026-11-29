import { supabase } from './supabase'

export type StudyData = {
  words: Word[]
  tasks: Task[]
  events: SchoolEvent[]
  notes: Note[]
  sessions: StudySession[]
  lessons: TimetableLesson[]
  subjects: string[]
}
export type Word = { id: string; term: string; meaning: string; subject: string; box: number; due: string; createdAt: string }
export type Task = { id: string; title: string; subject: string; due: string; priority: string; done: boolean }
export type SchoolEvent = { id: string; title: string; date: string; time: string; kind: string }
export type Note = { id: string; title: string; body: string; subject: string; updatedAt: string }
export type StudySession = { id: string; date: string; minutes: number }
export type TimetableLesson = {
  id: string
  day: number
  period: number
  subject: string
  start: string
  end: string
  room: string
  teacher: string
  notes: string
  kind: 'Lesson' | 'Test' | 'Class test' | 'Exam' | 'Other'
  fileIds: string[]
}

const KEY_PREFIX = 'studyhub-data-v1:'
export const emptyData: StudyData = {
  words: [], tasks: [], events: [], notes: [], sessions: [], lessons: [],
  subjects: []
}

export function loadLocal(userId: string): StudyData {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + userId)
    return raw ? { ...emptyData, ...JSON.parse(raw) } : emptyData
  } catch { return emptyData }
}
export function saveLocal(userId: string, data: StudyData) {
  localStorage.setItem(KEY_PREFIX + userId, JSON.stringify(data))
}

export async function pushCloud(userId: string, data: StudyData) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase.from('studyhub_data').upsert({
    user_id: userId, payload: data, updated_at: new Date().toISOString()
  }, { onConflict: 'user_id' })
  if (error) throw error
}
export async function pullCloud(userId: string): Promise<StudyData | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('studyhub_data')
    .select('payload').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data?.payload ? { ...emptyData, ...data.payload } : null
}
