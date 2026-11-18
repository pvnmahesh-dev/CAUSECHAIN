import { Decision } from '@prisma/client';
import { IEvidenceDocument } from '../models/evidenceDocument.model';

declare global {
  namespace Express {
    interface Request {
      resolvedDecision?: Decision;
      resolvedEvidence?: IEvidenceDocument;
    }
  }
}
