import { Request, Response } from 'express';
import {
  getApprovedEpsWithDetailUseCase,
  getRealisedEpsUseCase,
  getLeadsUseCase,
  manualSyncUseCase,
} from '../../Infrastructure/container';
import { AppError } from '../../Application/errors/AppError';
import { EpFilters } from '../../Application/use-cases/ep/EpFilters';
import { parsePageRequest } from '../../Application/use-cases/ep/Pagination';
import { Product } from '../../Domain/enums/Product';

// Shared error handler
function handleError(res: Response, err: unknown): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ message: err.message });
  } else {
    console.error(err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

/*
  Parses query-string filter params into the shared EpFilters shape
  All fields are optional, unknown/invalid values are ignored
*/
function parseFilters(query: Request['query']): EpFilters {
  const filters: EpFilters = {};

  if (typeof query['university'] === 'string')   filters.university  = query['university'];
  if (typeof query['fieldOfStudy'] === 'string') filters.fieldOfStudy = query['fieldOfStudy'];
  if (typeof query['search'] === 'string')       filters.search      = query['search'];
  if (typeof query['hostingMC'] === 'string')    filters.hostingMC   = query['hostingMC'];
  if (typeof query['hostingLC'] === 'string')    filters.hostingLC   = query['hostingLC'];
  if (typeof query['createdFrom'] === 'string')  filters.createdFrom = query['createdFrom'];
  if (typeof query['createdTo'] === 'string')    filters.createdTo   = query['createdTo'];
  if (query['hasPhone'] === 'true')  filters.hasPhone = true;
  if (query['hasPhone'] === 'false') filters.hasPhone = false;

  // Only a real integer becomes a constraint, so junk filters nothing rather
  // than matching nothing.
  /*
    Repeatable: ?ownerIds=a&ownerIds=b, or a single comma-separated value.
    Express gives an array for the first and a string for the second, so both
    are normalised here rather than in the query builder.
  */
  const ownerParam = query['ownerIds'];
  const ownerIds = Array.isArray(ownerParam)
    ? ownerParam.filter((v): v is string => typeof v === 'string')
    : typeof ownerParam === 'string'
      ? ownerParam.split(',').filter(Boolean)
      : [];
  if (ownerIds.length > 0) filters.ownerIds = ownerIds;

  const yearParam = Number(query['yearOfStudy']);
  if (Number.isInteger(yearParam) && yearParam > 0) filters.yearOfStudy = yearParam;

  const productParam = query['product'];
  if (typeof productParam === 'string' && Object.values(Product).includes(productParam as Product)) {
    filters.product = productParam as Product;
  }

  return filters;
}

export class ExpaController {
  /*
    POST /expa/sync
    Manual trigger: TL/VP can run a sync for their own department without waiting for cron
    Reads departmentId from the JWT token (set by authMiddleware)
  */
  static async manualSync(req: Request, res: Response): Promise<void> {
    try {
      const caller = req.user!;
      if (!caller.departmentId) {
        res.status(400).json({ message: 'No department assigned to your account' });
        return;
      }

      const result = await manualSyncUseCase.execute(caller.departmentId);

      res.status(200).json({
        message: 'Sync completed successfully',
        data: result,
      });
    } catch (err) {
      handleError(res, err);
    }
  }

  /*
    GET /expa/approved-eps
    Returns all APPROVED, REALIZED, COMPLETED, FINISHED EPs with ApprovedDetail joined

    Query filters are optional)
      ?university=  &fieldOfStudy=  &product=GV|GTA|GTE
      &hostingMC=   &hostingLC=
      &createdFrom= &createdTo=  (ISO date strings)
      &departmentId= (VP only: cross-department view)
  */
  static async getApprovedEps(req: Request, res: Response): Promise<void> {
    try {
      const caller = req.user!;
      const requestedDepartmentId = req.query['departmentId'] as string | undefined;
      const filters = parseFilters(req.query);
      const page = parsePageRequest(req.query['page'], req.query['pageSize']);

      const result = await getApprovedEpsWithDetailUseCase.execute(
        caller,
        requestedDepartmentId,
        filters,
        page,
      );

      res.status(200).json({
        data: result.data,
        count: result.data.length,
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      });
    } catch (err) {
      handleError(res, err);
    }
  }

  /*
    GET /expa/realised-eps
    Returns all REALIZED EPs with ApprovedDetail joined

    Same query filters as /approved-eps (minus the status filter: always REALIZED)
  */
  static async getRealisedEps(req: Request, res: Response): Promise<void> {
    try {
      const caller = req.user!;
      const requestedDepartmentId = req.query['departmentId'] as string | undefined;
      const filters = parseFilters(req.query);

      const eps = await getRealisedEpsUseCase.execute(caller, requestedDepartmentId, filters);

      res.status(200).json({ data: eps, count: eps.length });
    } catch (err) {
      handleError(res, err);
    }
  }

  /*
    GET /expa/leads
    Returns all LEAD, CONTACTED, INTERESTED EPs (no ApprovedDetail)

    Query filters (all optional):
      ?university=  &fieldOfStudy=  &product=GV|GTA|GTE
      &createdFrom= &createdTo=
      &departmentId= (VP only)
      &page= &pageSize=  (omit both to get every row, as before)
  */
  static async getLeads(req: Request, res: Response): Promise<void> {
    try {
      const caller = req.user!;
      const requestedDepartmentId = req.query['departmentId'] as string | undefined;
      const filters = parseFilters(req.query);
      const page = parsePageRequest(req.query['page'], req.query['pageSize']);

      const result = await getLeadsUseCase.execute(caller, requestedDepartmentId, filters, page);

      res.status(200).json({
        data: result.data,
        count: result.data.length,
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      });
    } catch (err) {
      handleError(res, err);
    }
  }
}
