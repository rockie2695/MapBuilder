import { useEditor } from '../store/editor'

export type DragTarget =
  | { kind: 'city'; id: string }
  | { kind: 'via'; roadId: string; index: number }
  | { kind: 'riverPoint'; riverId: string; index: number }
  | { kind: 'vertex'; areaId: string; index: number }
  | { kind: 'peak'; id: string }
  | { kind: 'leader'; id: string }

let target: DragTarget | null = null

export function beginDragTarget(next: DragTarget): void {
  target = next
  // A pointer drag and a march share the same undo transaction; end any march first.
  useEditor.getState().stopMarch()
  useEditor.getState().beginDrag()
}

export function getDragTarget(): DragTarget | null {
  return target
}

export function clearDragTarget(): void {
  target = null
}
