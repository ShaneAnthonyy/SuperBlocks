import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Block } from '../../types/game';
import {
  SuperBlocksScene,
  type SceneCallbacks,
  type SceneSyncPayload,
} from '../../scene/SuperBlocksScene';

export interface Stage3DHandle {
  startTrayDrag: (
    block: Block,
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number
  ) => void;
}

interface Stage3DProps {
  syncPayload: SceneSyncPayload;
  callbacks: SceneCallbacks;
}

export const Stage3D = forwardRef<Stage3DHandle, Stage3DProps>(function Stage3D(
  { syncPayload, callbacks },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SuperBlocksScene | null>(null);
  const callbacksRef = useRef<SceneCallbacks>(callbacks);
  callbacksRef.current = callbacks;
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const stableCallbacks: SceneCallbacks = {
      onCellHover: (c) => callbacksRef.current.onCellHover(c),
      onEmptyCellClick: (c) => callbacksRef.current.onEmptyCellClick(c),
      onTrayBlockTap: (id) => callbacksRef.current.onTrayBlockTap(id),
      onPlacedBlockTap: (id) => callbacksRef.current.onPlacedBlockTap(id),
      onPlacedBlockRightClick: (id) => callbacksRef.current.onPlacedBlockRightClick(id),
      onShowcaseInteract: (color) => callbacksRef.current.onShowcaseInteract?.(color),
      onBoardDragEnd: (id, src, anchor, over) =>
        callbacksRef.current.onBoardDragEnd(id, src, anchor, over),
      onBoardDragStateChange: (id, src) => callbacksRef.current.onBoardDragStateChange(id, src),
    };

    try {
      const instance = new SuperBlocksScene(el, stableCallbacks);
      sceneRef.current = instance;
      setWebglError(null);
      return () => {
        instance.dispose();
        sceneRef.current = null;
      };
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL context unavailable');
      return undefined;
    }
  }, []);

  useEffect(() => {
    sceneRef.current?.syncState(syncPayload);
  }, [syncPayload]);

  useImperativeHandle(
    ref,
    () => ({
      startTrayDrag(block, pointerId, pointerType, clientX, clientY) {
        sceneRef.current?.startExternalDrag(block, pointerId, pointerType, clientX, clientY);
      },
    }),
    []
  );

  return (
    <div
      ref={hostRef}
      className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#052131]"
      aria-label="3D Super Blocks tactile console"
    >
      {webglError && (
        <div className="flex h-full w-full items-center justify-center p-6 text-center">
          <div className="hud-capsule max-w-sm rounded-2xl p-5">
            <p className="font-mono-tech text-xs font-bold uppercase tracking-widest text-[#FF4F31]">
              WebGL Required
            </p>
            <p className="mt-2 text-xs text-[#C9DFEA]/75">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
});
