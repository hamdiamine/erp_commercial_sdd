import * as React from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, Printer } from "lucide-react";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@repo/ui";
import { apiRequestBlob } from "../../../lib/api-client.js";

interface QuotePdfPreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quoteId: string | null;
  numeroDevis: string;
  versionNum: number;
}

export function QuotePdfPreviewSheet({
  open,
  onOpenChange,
  quoteId,
  numeroDevis,
  versionNum
}: QuotePdfPreviewSheetProps) {
  const { t, i18n } = useTranslation(["sales", "common"]);
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);

  React.useEffect(() => {
    if (!open || !quoteId) {
      return;
    }

    let cancelled = false;
    let currentUrl: string | null = null;
    setLoading(true);
    setError(false);

    const lang = i18n.language === "ar" ? "ar" : "fr";
    void apiRequestBlob(`/api/sales/quotes/${quoteId}/pdf?lang=${lang}`)
      .then((blob) => {
        if (cancelled) return;
        currentUrl = URL.createObjectURL(blob);
        setBlobUrl(currentUrl);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }
      setBlobUrl(null);
    };
  }, [open, quoteId, i18n.language]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${numeroDevis}-v${String(versionNum)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handlePrint = () => {
    iframeRef.current?.contentWindow?.print();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="end"
        closeLabel={t("common:actions.close")}
        className="flex w-full flex-col sm:max-w-4xl"
      >
        <SheetHeader className="flex flex-row items-start justify-between gap-4 pe-8">
          <div className="space-y-1 text-start">
            <SheetTitle dir="ltr" className="tabular-nums">
              {t("sales:quotes.pdfSheet.title", { numero: numeroDevis, version: versionNum })}
            </SheetTitle>
            <SheetDescription>{t("sales:quotes.pdfSheet.description")}</SheetDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrint}
              disabled={!blobUrl}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>{t("sales:quotes.actions.printPdf")}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownload}
              disabled={!blobUrl}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              <span>{t("sales:quotes.actions.downloadPdf")}</span>
            </Button>
          </div>
        </SheetHeader>

        <div className="mt-4 flex-1 overflow-hidden rounded-md border border-border bg-muted/30">
          {loading && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span>{t("sales:quotes.pdfSheet.loading")}</span>
            </div>
          )}
          {!loading && error && (
            <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">
              {t("sales:quotes.pdfSheet.error")}
            </div>
          )}
          {!loading && !error && blobUrl && (
            <iframe
              ref={iframeRef}
              src={blobUrl}
              title={numeroDevis}
              className="h-full min-h-[70vh] w-full border-0"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
