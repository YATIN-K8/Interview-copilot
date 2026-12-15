import type { Dispatch, KeyboardEvent, SetStateAction } from "react";

type Position = { x: number; y: number };

export function tileMoveHandler(setPosition: Dispatch<SetStateAction<Position>>) {
  return (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(key)) return;
    event.preventDefault();
    setPosition(previous => key === "Home" ? { x: 0, y: 0 } : {
      x: previous.x + (key === "ArrowRight" ? 16 : key === "ArrowLeft" ? -16 : 0),
      y: previous.y + (key === "ArrowDown" ? 16 : key === "ArrowUp" ? -16 : 0),
    });
  };
}
