import { useState } from "react";

function extractDeviceId(device) {
  return String((device && (device.ID || device.id)) || "").trim();
}

function findDevicesNotYetAdded(alreadyAddedDevices, candidateDevices) {
  const alreadyAddedDeviceIds = new Set(alreadyAddedDevices.map(extractDeviceId));
  return candidateDevices.filter(
    (candidateDevice) => !alreadyAddedDeviceIds.has(extractDeviceId(candidateDevice)),
  );
}

/**
 * DefectSection and ReturnSection both keep a running list of
 * matched/ad-hoc scanned devices plus a de-dupe set of codes already
 * entered, and both resolve a scanned code the same way: try a real
 * lookup first, and if nothing matches, fall back to the bare code as a
 * brand-new device. This hook is that shared behavior.
 */
export function useScannedDeviceList({ onDuplicateCode, onDeviceAlreadyAdded } = {}) {
  const [scannedDevices, setScannedDevices] = useState([]);
  const [enteredDeviceCodes, setEnteredDeviceCodes] = useState(new Set());

  function hasCodeAlreadyBeenEntered(scannedCode) {
    return enteredDeviceCodes.has(scannedCode);
  }

  function addResolvedDevices(resolvedDevices, scannedCode) {
    const newlyAddedDevices = findDevicesNotYetAdded(scannedDevices, resolvedDevices);
    setEnteredDeviceCodes((previousCodes) => new Set(previousCodes).add(scannedCode));

    if (!newlyAddedDevices.length) {
      onDeviceAlreadyAdded?.(scannedCode);
      return newlyAddedDevices;
    }

    setScannedDevices((previousDevices) => [...previousDevices, ...newlyAddedDevices]);
    return newlyAddedDevices;
  }

  async function lookupMatchedDevicesSafely(lookupDeviceByCode, scannedCode) {
    try {
      return await lookupDeviceByCode(scannedCode);
    } catch (lookupError) {
      console.error(`Device lookup failed for code "${scannedCode}":`, lookupError);
      return [];
    }
  }

  async function scanDeviceCode(rawScannedCode, lookupDeviceByCode) {
    const scannedCode = rawScannedCode.trim();
    if (!scannedCode) return null;
    if (hasCodeAlreadyBeenEntered(scannedCode)) {
      onDuplicateCode?.(scannedCode);
      return null;
    }

    const matchedDevices = await lookupMatchedDevicesSafely(lookupDeviceByCode, scannedCode);
    const deviceWasMatched = matchedDevices.length > 0;
    const devicesToAdd = deviceWasMatched ? matchedDevices : [{ ID: scannedCode }];
    const addedDevices = addResolvedDevices(devicesToAdd, scannedCode);

    return { addedDevices, deviceWasMatched };
  }

  function removeScannedDevice(deviceId) {
    setScannedDevices((previousDevices) =>
      previousDevices.filter((device) => extractDeviceId(device) !== deviceId),
    );
    setEnteredDeviceCodes((previousCodes) => {
      const nextCodes = new Set(previousCodes);
      nextCodes.delete(deviceId);
      return nextCodes;
    });
  }

  function clearScannedDevices() {
    setScannedDevices([]);
    setEnteredDeviceCodes(new Set());
  }

  return {
    scannedDevices,
    enteredDeviceCodes,
    hasCodeAlreadyBeenEntered,
    addResolvedDevices,
    scanDeviceCode,
    removeScannedDevice,
    clearScannedDevices,
  };
}

export { extractDeviceId };
