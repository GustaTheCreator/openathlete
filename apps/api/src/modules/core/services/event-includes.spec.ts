import { EVENT_INCLUDES, EVENT_LIST_INCLUDES } from './event-includes';

describe('EVENT_LIST_INCLUDES', () => {
  it('leaves the records to the single activity read', () => {
    expect(EVENT_LIST_INCLUDES.activity.select).not.toHaveProperty('records');
    expect(EVENT_INCLUDES.activity.select.records).toBe(true);
  });
});
