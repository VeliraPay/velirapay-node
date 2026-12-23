import type { Page } from '../page.ts';
import { InvalidArgumentError } from '../errors.ts';
import type { ActivityListParams } from '../params.ts';
import { Activity } from '../resources/activity.ts';
import { Service } from './service.ts';

/** The /v1/activity endpoint. Needs activity:read. */
export class ActivityService extends Service {
    /**
     * List the account's activity log, newest first: the API key's mode, and what belongs to none, such as sign-ins.
     *
     * A `from` or `to` that is not a day written as YYYY-MM-DD throws an InvalidArgumentError, since the API would ignore it and list the whole log.
     */
    async list(params: ActivityListParams = {}): Promise<Page<Activity>> {
        for (const key of ['from', 'to'] as const) {
            const value: unknown = params[key];

            if (value !== undefined && value !== null && value !== '' && !isDay(value)) {
                throw new InvalidArgumentError(`The activity log's ${key} takes a day written as YYYY-MM-DD, such as 2026-11-01, not ${String(value)}.`);
            }
        }

        return this.page('/v1/activity', params, (entry) => new Activity(entry));
    }

    /** Iterate over the whole activity log, newest first, fetching pages as they are reached. */
    async *iterator(params: Omit<ActivityListParams, 'page'> = {}): AsyncGenerator<Activity, void, undefined> {
        yield* (await this.list(params)).autoPagingIterator();
    }
}

/** Whether a value is a real day written as YYYY-MM-DD. */
function isDay(value: unknown): boolean {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const day = new Date(`${value}T00:00:00Z`);

    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}
