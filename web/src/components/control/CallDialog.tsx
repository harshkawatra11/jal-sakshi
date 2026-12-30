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
    QRCode.toDataURL(url, { width: 440, margin: 1, color: { dark: "#182036", light: "#ffffff" } }).then(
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
      className="pop m-auto w-[min(400px,calc(100vw-24px))] rounded-[14px] bg-white p-6 text-indigo-900 shadow-lift"
    >
      <div className="flex items-start gap-2">
        <h2 id="call-title" className="flex-1 text-[20px] font-semibold leading-6">
          Call {village}, attempt {attempt} of 3
        </h2>
        <button type="button" aria-label="Close" className="btn -mr-2 -mt-1 w-8 !px-0 text-ink-500 hover:bg-cloth-50" onClick={() => ref.current?.close()}>
          <X aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-body text-ink-500">Scan with any phone to answer as the resident. The call speaks Hindi.</p>
      <div className="mx-auto mt-4 size-[224px] rounded-lg border border-line p-3">
        {qr && (
          // A data URL made in the browser: nothing for an image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR code that opens the village call" width={200} height={200} className="size-full" />
        )}
      </div>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-primary btn-full mt-4">
        Open here
      </a>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-note text-ink-500">Nobody picked up? A missed call never holds a payment.</p>
        <button type="button" className="btn btn-quiet shrink-0" onClick={onMissed}>
          No answer
        </button>
      </div>
    </dialog>
  );
}
