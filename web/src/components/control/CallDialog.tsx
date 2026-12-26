"use client";

import { X } from "@phosphor-icons/react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";

export function CallDialog({
  url,
  village,
  attempt,
  onClose,
  onMissed,
}: {
  url: string;
  village: string;
  attempt: number;
  onClose: () => void;
  onMissed: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { width: 440, margin: 1, color: { dark: "#141e3c", light: "#ffffff" } }).then(
      (d) => live && setQr(d),
    );
    return () => {
      live = false;
    };
  }, [url]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="call-title"
      className="m-auto w-[min(380px,calc(100vw-24px))] rounded-md bg-white p-5 text-indigo-900 shadow-lift"
    >
      <div className="flex items-start gap-2">
        <h2 id="call-title" className="flex-1 text-xl font-bold leading-tight">
          Call {village}, attempt {attempt} of 3
        </h2>
        <button type="button" aria-label="Close" className="btn btn-quiet w-9 !px-0" onClick={() => ref.current?.close()}>
          <X aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-sm text-ink-500">Scan with any phone to answer as the resident. The call speaks Hindi.</p>
      <div className="mx-auto mt-3 size-[200px]">
        {qr && (
          // A data URL made in the browser: nothing for an image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR code that opens the village call" width={200} height={200} />
        )}
      </div>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-quiet mt-3 w-full">
        Open here
      </a>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-sm text-ink-500">Nobody picked up? A missed call never holds a payment.</p>
        <button type="button" className="btn btn-quiet shrink-0" onClick={onMissed}>
          No answer
        </button>
      </div>
    </dialog>
  );
}
