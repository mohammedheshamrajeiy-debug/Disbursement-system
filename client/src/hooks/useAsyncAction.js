import { useRef, useState } from "react";

/**
 * DevicesScreen had two hand-rolled copies of "ignore this call if the
 * previous one hasn't finished yet" (fetchCarton's cartonFetchBusy,
 * saveAndDeduct's saveBusy) — both guarding against the exact same bug: a
 * double click/Enter firing an async action twice before the first
 * request resolves. This hook is that guard, written once.
 *
 * It only owns the "is this already running" concern. Error handling
 * stays with the caller, since what a failure should say to the user is
 * different for every action.
 */
export function useAsyncAction(performAction) {
  const [isActionRunning, setIsActionRunning] = useState(false);
  const isActionRunningRef = useRef(false);

  async function runAction(...actionArgs) {
    if (isActionRunningRef.current) return undefined;
    isActionRunningRef.current = true;
    setIsActionRunning(true);
    try {
      return await performAction(...actionArgs);
    } finally {
      isActionRunningRef.current = false;
      setIsActionRunning(false);
    }
  }

  return [isActionRunning, runAction];
}
