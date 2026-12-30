import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { orNotFound, P, PrismaService, RequestContext, StorageService } from '../../../shared';
import { AuditService } from '../../audit';

/** Files attached to an employee: seen by the person and HR, managed by HR. */
@Injectable()
export class EmployeeDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(employeeId: string) {
    await this.assertCanSeeDocuments(employeeId);
    return this.prisma.db.employeeDocument.findMany({ where: { employeeId }, orderBy: { createdAt: 'desc' } });
  }

  async upload(employeeId: string, type: string, file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a file to upload');
    const isSelf = this.ctx.actor.employeeId === employeeId;
    if (!isSelf && !this.ctx.can(P.EmployeesManage)) throw new ForbiddenException();
    orNotFound(await this.prisma.db.employee.findUnique({ where: { id: employeeId }, select: { id: true } }), 'Employee');
    const key = await this.storage.put(`${this.ctx.companyId}/employees/${employeeId}`, file);
    const doc = await this.prisma.db.employeeDocument.create({
      data: {
        companyId: this.ctx.companyId, employeeId, type, fileName: file.originalname.slice(0, 200), storageKey: key,
        mimeType: file.mimetype, size: file.size, uploadedById: this.ctx.actor.userId,
      },
    });
    await this.audit.record({ action: 'employee.document_uploaded', entity: 'Employee', entityId: employeeId, summary: `${type}: ${doc.fileName}` });
    return doc;
  }

  async download(employeeId: string, docId: string) {
    await this.assertCanSeeDocuments(employeeId);
    const doc = await this.find(employeeId, docId);
    return { doc, stream: await this.storage.stream(doc.storageKey) };
  }

  async remove(employeeId: string, docId: string) {
    if (!this.ctx.can(P.EmployeesManage)) throw new ForbiddenException();
    const doc = await this.find(employeeId, docId);
    await this.prisma.db.employeeDocument.delete({ where: { id: docId } });
    await this.storage.remove(doc.storageKey);
    await this.audit.record({ action: 'employee.document_deleted', entity: 'Employee', entityId: employeeId, summary: doc.fileName });
  }

  private async find(employeeId: string, docId: string) {
    return orNotFound(await this.prisma.db.employeeDocument.findFirst({ where: { id: docId, employeeId } }), 'Document');
  }

  private async assertCanSeeDocuments(employeeId: string) {
    if (this.ctx.actor.employeeId === employeeId || this.ctx.can(P.EmployeesSensitive)) return;
    throw new ForbiddenException('You cannot view these documents');
  }
}
