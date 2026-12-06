export type UserRole = "STUDENT" | "PROFESSOR" | "RESEARCHER" | "STAFF" | "LIBRARIAN";
export type Visibility = "PRIVATE" | "UNLISTED" | "INSTITUTION" | "PUBLIC";
export type ListRole = "OWNER" | "EDITOR" | "VIEWER" | "READER" | "NONE";
export type CollaboratorPermission = "VIEWER" | "EDITOR";

export interface Actor {
  id: number;
  role: UserRole;
  name: string;
  email: string;
}

export interface ListAccess {
  role: ListRole;
  canView: boolean;
  canEdit: boolean;
  canManage: boolean;
  canDiscover: boolean;
}

/**
 * The single implementation of reading-list visibility. Route handlers,
 * list pages and services all call this, and the discovery query mirrors it
 * as a SQL predicate. The 24-cell matrix test asserts the two agree.
 */
export function evaluateListAccess(input: {
  actor: { id: number; role: UserRole } | null;
  list: { ownerId: number; visibility: Visibility };
  collaborator: { permission: CollaboratorPermission } | null;
  viaUnlistedLink?: boolean;
}): ListAccess {
  const { actor, list, collaborator, viaUnlistedLink = false } = input;

  if (actor && actor.id === list.ownerId) {
    return {
      role: "OWNER",
      canView: true,
      canEdit: true,
      canManage: true,
      canDiscover: list.visibility !== "PRIVATE",
    };
  }

  if (actor && collaborator) {
    return {
      role: collaborator.permission === "EDITOR" ? "EDITOR" : "VIEWER",
      canView: true,
      canEdit: collaborator.permission === "EDITOR",
      canManage: false,
      canDiscover: false,
    };
  }

  const admitted =
    list.visibility === "PUBLIC" ||
    (list.visibility === "INSTITUTION" && Boolean(actor)) ||
    (list.visibility === "UNLISTED" && viaUnlistedLink);

  return admitted
    ? {
        role: "READER",
        canView: true,
        canEdit: false,
        canManage: false,
        canDiscover: list.visibility !== "UNLISTED",
      }
    : {
        role: "NONE",
        canView: false,
        canEdit: false,
        canManage: false,
        canDiscover: false,
      };
}

export const ROLE_LABELS: Record<UserRole, string> = {
  STUDENT: "Student",
  PROFESSOR: "Professor",
  RESEARCHER: "Researcher",
  STAFF: "Staff",
  LIBRARIAN: "Librarian",
};

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  PRIVATE: "Private",
  UNLISTED: "Unlisted",
  INSTITUTION: "Institution",
  PUBLIC: "Public",
};

export const LIST_KIND_LABELS = {
  PERSONAL: "Personal",
  COURSE: "Course",
  THEMATIC: "Thematic",
} as const;
