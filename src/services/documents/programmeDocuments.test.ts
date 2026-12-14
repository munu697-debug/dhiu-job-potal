import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanupProgrammeFiles, uploadProgrammeFiles } from './programmeDocuments'
import { removeUnusedDocument, uploadPrivateDocument } from './documentService'

vi.mock('./documentService', () => ({
  uploadPrivateDocument: vi.fn(),
  removeUnusedDocument: vi.fn(),
}))

describe('programme documents', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uploads files in nested fields and retains only safe references', async () => {
    vi.mocked(uploadPrivateDocument).mockResolvedValueOnce({ documentId: 'doc-1' })
    const file = new File(['hello'], 'photo.png', { type: 'image/png' })
    const ids: string[] = []
    const result = await uploadProgrammeFiles({ documents: { photo: { fileName: file.name, fileSize: file.size, file } } }, ids)
    expect(result).toEqual({ documents: { photo: { fileName: 'photo.png', fileSize: 5, documentId: 'doc-1' } } })
    expect(ids).toEqual(['doc-1'])
    expect(uploadPrivateDocument).toHaveBeenCalledWith(file, 'other')
  })

  it('keeps successful upload IDs available for cleanup if a later upload fails', async () => {
    vi.mocked(uploadPrivateDocument).mockResolvedValueOnce({ documentId: 'doc-1' }).mockRejectedValueOnce(new Error('failed'))
    const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' })
    const ids: string[] = []
    await expect(uploadProgrammeFiles([{ file }, { file }], ids)).rejects.toThrow('failed')
    await cleanupProgrammeFiles(ids)
    expect(removeUnusedDocument).toHaveBeenCalledWith('doc-1')
  })
})
