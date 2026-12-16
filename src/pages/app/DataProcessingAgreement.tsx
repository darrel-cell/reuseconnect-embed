import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FileText,
  Download,
  CheckCircle2,
  Shield,
  Loader2,
  AlertCircle,
  Building2,
  UserCheck,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/auth-context";
import { useAcceptDpa, useDpaStatus } from "@/hooks/useDpa";
import { dpaService } from "@/services/dpa.service";
import { parseDpaDocument } from "@/lib/dpa-document";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const DataProcessingAgreement = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const clientIdParam = searchParams.get("clientId");
  const { data: status, isLoading, error, refetch } = useDpaStatus(clientIdParam);
  const acceptDpa = useAcceptDpa();

  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [noticeAttention, setNoticeAttention] = useState("");
  const [noticeEmail, setNoticeEmail] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [representativePosition, setRepresentativePosition] = useState("");
  const [representativeEmail, setRepresentativeEmail] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingContract, setDownloadingContract] = useState(false);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState(false);

  const documentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!status) return;
    setCompanyName(status.client.organisationName || "");
    setCompanyAddress(status.client.address || "");
    setNoticeAttention(status.client.noticeAttention || "");
    setNoticeEmail(status.client.noticeEmail || "");
    if (user) {
      setRepresentativeName((prev) => prev || user.name || "");
      setRepresentativeEmail((prev) => prev || user.email || "");
    }
    setHasScrolledToEnd(!!status.accepted);
    setAccepted(false);
  }, [status, user]);

  // Reading copy: keep Controller placeholders. Clients read before entering details.
  // Only the accepted record / accepted PDF is filled with their company info.
  // Processor (RTG) contacts are already real in status.contract.content.
  const readingContent = useMemo(() => {
    if (!status?.contract.content) return "";
    if (status.accepted && status.acceptance) {
      let text = status.contract.content;
      const replacements: Array<[RegExp, string]> = [
        [/\[\s*Company Name\s*\]/gi, status.acceptance.companyName],
        [/\[COMPANY NAME\]/g, status.acceptance.companyName],
        [/\[\s*Company Address\s*\]/gi, status.acceptance.companyAddress],
        [/\[COMPANY ADDRESS\]/g, status.acceptance.companyAddress],
        [/\[COMPANY DPO OR DIRECTOR\]/g, status.acceptance.noticeAttention],
        [/\[DPO EMAIL ADDRESS\]/g, status.acceptance.noticeEmail],
        [/\[CLIENT CONTACT NAME\]/g, status.acceptance.representativeName],
      ];
      for (const [pattern, value] of replacements) {
        text = text.replace(pattern, value);
      }
      return text;
    }
    return status.contract.content;
  }, [status]);

  const document = useMemo(() => parseDpaDocument(readingContent), [readingContent]);

  const onDocumentScroll = () => {
    const el = documentRef.current;
    if (!el || hasScrolledToEnd) return;
    const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (remaining < 48) {
      setHasScrolledToEnd(true);
    }
  };

  // Short documents (or already accepted) should not block acceptance on scroll.
  useEffect(() => {
    if (!status || status.accepted) return;
    const el = documentRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 8) {
      setHasScrolledToEnd(true);
    }
  }, [status, document]);

  const handleAccept = async () => {
    if (!hasScrolledToEnd) {
      toast.error("Please scroll the agreement to the end before accepting");
      return;
    }
    if (!accepted) {
      toast.error("Please confirm you are authorised to accept");
      return;
    }
    try {
      await acceptDpa.mutateAsync({
        clientId: clientIdParam || undefined,
        companyName: companyName.trim(),
        companyAddress: companyAddress.trim(),
        noticeAttention: noticeAttention.trim(),
        noticeEmail: noticeEmail.trim(),
        representativeName: representativeName.trim(),
        representativePosition: representativePosition.trim(),
        representativeEmail: representativeEmail.trim(),
        accepted: true,
      });
      toast.success("Data Processing Agreement accepted");
      await refetch();
    } catch (err) {
      toast.error("Could not accept the agreement", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    }
  };

  const handleDownloadAccepted = async () => {
    if (!status?.acceptance?.id) return;
    setDownloading(true);
    try {
      await dpaService.downloadAcceptancePdf(status.acceptance.id);
    } catch (err) {
      toast.error("Could not download the accepted copy", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadContract = async () => {
    setDownloadingContract(true);
    try {
      // Review PDF stays unfilled for Controller fields (same as on-screen reading copy).
      await dpaService.downloadContractPdf();
    } catch (err) {
      toast.error("Could not download the contract PDF", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setDownloadingContract(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading agreement…
      </div>
    );
  }

  if (error || !status) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Unable to load agreement</AlertTitle>
        <AlertDescription>
          {error instanceof Error ? error.message : "Please try again later."}
        </AlertDescription>
      </Alert>
    );
  }

  const canAcceptNow = status.canAccept && !status.accepted;
  const acceptEnabled = canAcceptNow && hasScrolledToEnd && accepted;

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-16">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Shield className="h-4 w-4" />
              <span>Legal · Data protection</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Data Processing Agreement
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              UK GDPR Article 28 contract between your organisation (Controller) and Reuse
              Technology Group Ltd (Processor) for IT asset disposal and related services.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Version {status.version}</Badge>
            <Badge variant="outline">Effective {status.contract.effectiveFrom}</Badge>
            {status.accepted ? (
              <Badge className="bg-success/15 text-success hover:bg-success/15">Accepted</Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-700 dark:text-amber-400"
              >
                Acceptance required
              </Badge>
            )}
          </div>
        </div>
      </div>

      {status.accepted && status.acceptance ? (
        <Card className="border-success/30 bg-success/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              Agreement in force for this organisation
            </CardTitle>
            <CardDescription>
              Version {status.acceptance.version} accepted on{" "}
              {new Date(status.acceptance.acceptedAt).toLocaleString("en-GB", {
                timeZone: "Europe/London",
              })}{" "}
              by {status.acceptance.representativeName} ({status.acceptance.representativePosition}).
              A durable copy is retained with the acceptance record.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {status.acceptance.hasDocument && (
              <Button size="sm" variant="outline" onClick={handleDownloadAccepted} disabled={downloading}>
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Download accepted copy (PDF)
              </Button>
            )}
            <Button size="sm" asChild>
              <Link to="/booking">Continue to booking</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Alert>
          <FileText className="h-4 w-4" />
          <AlertTitle>Required before collection bookings</AlertTitle>
          <AlertDescription>
            Review the full agreement, complete the controller details, then confirm acceptance.
            Account approval does not replace this step.
            {!status.canAccept && (
              <span className="mt-2 block font-medium">
                Only an authorised representative of the client company can accept. Partners and
                admins can view status for this organisation.
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Agreement document</h2>
            <p className="text-sm text-muted-foreground">
              Full contract and schedules (v{status.version}). Read this first — Controller details
              appear as placeholders (e.g. [COMPANY NAME]) until you complete and accept below.
              Processor (Reuse Technology Group) contacts are already filled.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadContract}
            disabled={downloadingContract}
          >
            {downloadingContract ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Download className="h-4 w-4 mr-2" />
            )}
            Download PDF
          </Button>
        </div>

        <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <span>
                {status.contract.title} · v{status.contract.version}
              </span>
            </div>
            {canAcceptNow && (
              <span
                className={cn(
                  "text-xs",
                  hasScrolledToEnd ? "text-success" : "text-muted-foreground"
                )}
              >
                {hasScrolledToEnd ? "Document reviewed" : "Scroll to the end to continue"}
              </span>
            )}
          </div>

          <div
            ref={documentRef}
            onScroll={onDocumentScroll}
            className="h-[min(75vh,800px)] overflow-y-auto bg-background"
          >
            <article className="mx-auto max-w-3xl space-y-8 p-6 text-sm leading-relaxed text-muted-foreground sm:p-8">
              {document.title && (
                <h2 className="text-center text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {document.title}
                  {document.versionLabel ? ` ${document.versionLabel}` : ""}
                </h2>
              )}

              {document.sections
                .filter(
                  (section) =>
                    !section.heading ||
                    !/^APPROVAL AND VERSION CONTROL$/i.test(section.heading)
                )
                .map((section, sectionIndex) => (
                <div
                  key={`${section.heading ?? "intro"}-${sectionIndex}`}
                  className="space-y-3"
                >
                  {section.heading && (() => {
                    const scheduleMatch = section.heading.match(
                      /^(Schedule\s+\d+)\s*(.*)$/i
                    );
                    if (scheduleMatch) {
                      const [, label, title] = scheduleMatch;
                      return (
                        <h3 className="text-base font-bold text-foreground">
                          <span className="text-primary">{label}</span>
                          {title ? (
                            <>
                              <span className="mx-2 font-normal text-muted-foreground">
                                —
                              </span>
                              <span>{title.trim()}</span>
                            </>
                          ) : null}
                        </h3>
                      );
                    }
                    return (
                      <h3 className="text-base font-bold text-foreground">
                        {section.heading}
                      </h3>
                    );
                  })()}
                  {section.blocks.map((block, blockIndex) => {
                    if (block.kind === "list") {
                      return (
                        <ul
                          key={`${sectionIndex}-list-${blockIndex}`}
                          className="list-none space-y-1.5 pl-0"
                        >
                          {block.items.map((item, itemIndex) => (
                            <li
                              key={itemIndex}
                              style={{
                                paddingLeft: `${Math.min(item.indent, 4) * 1.25}rem`,
                              }}
                            >
                              {item.text}
                            </li>
                          ))}
                        </ul>
                      );
                    }
                    if (block.kind === "table") {
                      return (
                        <div
                          key={`${sectionIndex}-table-${blockIndex}`}
                          className="overflow-x-auto rounded-md border border-border"
                        >
                          <Table className="border-collapse">
                            <TableHeader>
                              <TableRow className="hover:bg-transparent border-b border-border">
                                {block.headers.map((header, headerIndex) => (
                                  <TableHead
                                    key={headerIndex}
                                    className="h-auto whitespace-normal border-r border-border px-3 py-2 text-xs font-semibold text-foreground last:border-r-0"
                                  >
                                    {header}
                                  </TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {block.rows.map((row, rowIndex) => (
                                <TableRow
                                  key={rowIndex}
                                  className="border-b border-border hover:bg-muted/30 last:border-b-0"
                                >
                                  {block.headers.map((_, colIndex) => (
                                    <TableCell
                                      key={colIndex}
                                      className="align-top border-r border-border px-3 py-2 text-xs leading-relaxed text-muted-foreground last:border-r-0"
                                    >
                                      {row[colIndex] ?? ""}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      );
                    }
                    return (
                      <p key={`${sectionIndex}-p-${blockIndex}`}>{block.text}</p>
                    );
                  })}
                </div>
              ))}

            </article>
          </div>
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Controller details
          </CardTitle>
          <CardDescription>
            Complete these after reading. They are recorded on acceptance and appear on your
            accepted copy (they are not filled into the reading draft above).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="companyName">Legal company name</Label>
            <Input
              id="companyName"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              disabled={!canAcceptNow}
              required
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="companyAddress">Registered office address</Label>
            <Input
              id="companyAddress"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
              disabled={!canAcceptNow}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="noticeAttention">Breach / notice attention</Label>
            <Input
              id="noticeAttention"
              value={noticeAttention}
              onChange={(e) => setNoticeAttention(e.target.value)}
              disabled={!canAcceptNow}
              placeholder="DPO or director name"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="noticeEmail">Breach notification email</Label>
            <Input
              id="noticeEmail"
              type="email"
              value={noticeEmail}
              onChange={(e) => setNoticeEmail(e.target.value)}
              disabled={!canAcceptNow}
              required
            />
          </div>
        </CardContent>
      </Card>

      {canAcceptNow && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <UserCheck className="h-4 w-4" />
              Authorised acceptance
            </CardTitle>
            <CardDescription>
              Confirm you have authority to bind the Controller. Acceptance is recorded with your
              identity, the document version, and the time of acceptance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="repName">Full name</Label>
                <Input
                  id="repName"
                  value={representativeName}
                  onChange={(e) => setRepresentativeName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="repPosition">Position / role</Label>
                <Input
                  id="repPosition"
                  value={representativePosition}
                  onChange={(e) => setRepresentativePosition(e.target.value)}
                  placeholder="e.g. Director, DPO, IT Manager"
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="repEmail">Business email</Label>
                <Input
                  id="repEmail"
                  type="email"
                  value={representativeEmail}
                  onChange={(e) => setRepresentativeEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <Separator />

            <div
              className={cn(
                "flex items-start gap-3 rounded-md border p-4",
                !hasScrolledToEnd && "opacity-60"
              )}
            >
              <Checkbox
                id="dpaAccept"
                checked={accepted}
                disabled={!hasScrolledToEnd}
                onCheckedChange={(v) => setAccepted(v === true)}
              />
              <Label
                htmlFor="dpaAccept"
                className={cn(
                  "text-sm font-normal leading-snug",
                  hasScrolledToEnd ? "cursor-pointer" : "cursor-not-allowed"
                )}
              >
                I confirm I am authorised to bind the client company named above, and I accept this
                Data Processing Agreement and schedules on its behalf.
              </Label>
            </div>

            {!hasScrolledToEnd && (
              <p className="text-xs text-muted-foreground">
                Scroll through the agreement document to the end to enable acceptance.
              </p>
            )}

            <Button
              className="w-full sm:w-auto"
              onClick={handleAccept}
              disabled={!acceptEnabled || acceptDpa.isPending}
            >
              {acceptDpa.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Recording acceptance…
                </>
              ) : (
                "Accept Data Processing Agreement"
              )}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DataProcessingAgreement;
