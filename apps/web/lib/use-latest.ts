"use client";
import { useRef } from "react";
/** Ref that always holds the value of the latest render, for effects that must not re-run on it. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
