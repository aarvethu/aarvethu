// Repository contracts for the REST-backed adapter (migration plan §8).
// The local adapter implements the same behaviour against the browser store.
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface SessionDTO {
  role: "guest" | "student" | "guide" | "support" | "admin" | "college";
  studentId?: string;
  guideId?: string;
  name?: string;
}

export interface SessionRepo {
  get(): Promise<SessionDTO>;
  signIn(role: SessionDTO["role"]): Promise<SessionDTO>;
  signOut(): Promise<void>;
}

export interface OrderDTO {
  id: string;
  purpose: string;
  refId: string;
  amount: number;
  status: "created" | "attempted" | "captured" | "failed";
  gatewayRef?: string;
}

export interface PaymentsRepo {
  listOrders(): Promise<Page<OrderDTO>>;
  createOrder(input: { purpose: string; refId: string; amount: number }): Promise<OrderDTO>;
  attempt(orderId: string, outcome: "captured" | "failed" | "uncaptured", method: string): Promise<OrderDTO>;
  refund(orderId: string, kind: "gateway" | "manual"): Promise<{ id: string; status: string }>;
}

export interface ApplicationsRepo {
  listMine(): Promise<Page<unknown>>;
  saveDraft(input: { collegeId: string; courseId: string; step: number }): Promise<{ id: string }>;
  submit(collegeId: string, courseId: string): Promise<{ id: string }>;
}

export interface LeadsRepo {
  listOpen(): Promise<Page<unknown>>;
  acquire(leadId: string): Promise<{ id: string; status: string }>;
}

export interface ExtClaimsRepo {
  list(): Promise<Page<unknown>>;
  submit(input: unknown): Promise<{ id: string }>;
  step1(id: string, decision: "approve" | "reject", note?: string): Promise<unknown>;
  step2(id: string, decision: "approve" | "reject", note?: string): Promise<unknown>;
  sweep(): Promise<{ rejected: number }>;
}

export interface OpsRepo {
  tickets: Page<unknown>;
  grievances: Page<unknown>;
  refunds: Page<unknown>;
  handoffs: Page<unknown>;
}
