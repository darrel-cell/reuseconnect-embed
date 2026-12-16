import { apiClient } from './api-client';

export interface DpaContract {
  version: string;
  title: string;
  effectiveFrom: string;
  content: string;
  processor: {
    name: string;
    address: string;
    noticeAttention: string;
    noticeEmail: string;
  };
}

export interface DpaAcceptanceSummary {
  id: string;
  version: string;
  acceptedAt: string;
  representativeName: string;
  representativePosition: string;
  representativeEmail: string;
  companyName: string;
  companyAddress: string;
  noticeAttention: string;
  noticeEmail: string;
  acceptedBy: { id: string; name: string; email: string } | null;
  hasDocument: boolean;
}

export interface DpaStatus {
  required: boolean;
  version: string;
  accepted: boolean;
  canAccept: boolean;
  client: {
    id: string;
    organisationName: string;
    address: string;
    registrationNumber: string;
    noticeAttention: string;
    noticeEmail: string;
  };
  acceptance: DpaAcceptanceSummary | null;
  contract: DpaContract;
}

export interface DpaAcceptPayload {
  clientId?: string;
  companyName: string;
  companyAddress: string;
  noticeAttention: string;
  noticeEmail: string;
  representativeName: string;
  representativePosition: string;
  representativeEmail: string;
  accepted: boolean;
}

export interface DpaBookingCheck {
  clientId: string;
  accepted: boolean;
  isOwnOrganisation: boolean;
}

class DpaService {
  /** Own-organisation DPA status for the signed-in client/partner. */
  async getStatus(): Promise<DpaStatus> {
    return apiClient.get<DpaStatus>('/dpa/status');
  }

  /** Booking gate only — accepted flag for a bookable client. */
  async getBookingCheck(clientId?: string): Promise<DpaBookingCheck> {
    const params = new URLSearchParams();
    if (clientId) params.set('clientId', clientId);
    const qs = params.toString();
    return apiClient.get<DpaBookingCheck>(`/dpa/booking-check${qs ? `?${qs}` : ''}`);
  }

  async accept(payload: DpaAcceptPayload): Promise<DpaStatus> {
    return apiClient.post<DpaStatus>('/dpa/accept', payload);
  }

  async downloadAcceptancePdf(acceptanceId: string): Promise<void> {
    const { blob, fileName } = await apiClient.getBlob(`/dpa/acceptances/${acceptanceId}/pdf`);
    this.triggerDownload(blob, fileName || 'DPA-accepted.pdf');
  }

  private contractPdfQuery(fill?: {
    companyName?: string;
    companyAddress?: string;
    noticeAttention?: string;
    noticeEmail?: string;
    representativeName?: string;
  }): string {
    const params = new URLSearchParams();
    if (fill?.companyName) params.set('companyName', fill.companyName);
    if (fill?.companyAddress) params.set('companyAddress', fill.companyAddress);
    if (fill?.noticeAttention) params.set('noticeAttention', fill.noticeAttention);
    if (fill?.noticeEmail) params.set('noticeEmail', fill.noticeEmail);
    if (fill?.representativeName) params.set('representativeName', fill.representativeName);
    const qs = params.toString();
    return `/dpa/contract.pdf${qs ? `?${qs}` : ''}`;
  }

  async fetchContractPdfBlob(fill?: {
    companyName?: string;
    companyAddress?: string;
    noticeAttention?: string;
    noticeEmail?: string;
    representativeName?: string;
  }): Promise<Blob> {
    const { blob } = await apiClient.getBlob(this.contractPdfQuery(fill));
    return blob;
  }

  async downloadContractPdf(fill?: {
    companyName?: string;
    companyAddress?: string;
    noticeAttention?: string;
    noticeEmail?: string;
    representativeName?: string;
  }): Promise<void> {
    const { blob, fileName } = await apiClient.getBlob(this.contractPdfQuery(fill));
    this.triggerDownload(blob, fileName || 'Data-Processing-Agreement.pdf');
  }

  private triggerDownload(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}

export const dpaService = new DpaService();
