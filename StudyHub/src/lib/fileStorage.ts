
import { supabase } from './supabase'

const BUCKET = 'studyhub-files'

export type LibraryFile = {
  id: string
  owner_id: string
  name: string
  storage_path: string
  folder: string
  tags: string[]
  mime_type: string | null
  size_bytes: number
  created_at: string
}

export async function listFiles() {
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data, error } = await supabase
    .from('studyhub_files')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data as LibraryFile[]
}

export async function uploadFile(
  userId: string,
  file: File,
  folder: string
) {
  if (!supabase) throw new Error('Supabase is not configured.')
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('Maximum file size is 50 MB.')
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `${userId}/${crypto.randomUUID()}_${safeName}`

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false
    })

  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('studyhub_files')
    .insert({
      owner_id: userId,
      name: file.name,
      storage_path: path,
      folder: folder || 'General',
      tags: [],
      mime_type: file.type || null,
      size_bytes: file.size
    })
    .select()
    .single()

  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    throw error
  }

  return data as LibraryFile
}

export async function getFileUrl(path: string) {
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 60)

  if (error) throw error
  return data.signedUrl
}

export async function renameFile(id: string, name: string, folder: string) {
  if (!supabase) throw new Error('Supabase is not configured.')

  const { error } = await supabase
    .from('studyhub_files')
    .update({ name, folder })
    .eq('id', id)

  if (error) throw error
}

export async function deleteFile(file: LibraryFile) {
  if (!supabase) throw new Error('Supabase is not configured.')

  const { error: storageError } = await supabase.storage
    .from(BUCKET)
    .remove([file.storage_path])

  if (storageError) throw storageError

  const { error } = await supabase
    .from('studyhub_files')
    .delete()
    .eq('id', file.id)

  if (error) throw error
}
