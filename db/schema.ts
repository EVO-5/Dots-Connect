import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,index,uniqueIndex} from 'drizzle-orm/sqlite-core';
export const records=sqliteTable('directory',{
  k:text('k').primaryKey(),
  revision:text('revision').notNull(),
  envelope:text('envelope').notNull(),

});

// Singleton, maintained by the mailbox migration's triggers.
export const inboxUsage=sqliteTable('inbox_usage',{
  id:integer('id').primaryKey().notNull(),
  items:integer('items').notNull(),
  bytes:integer('bytes').notNull(),
});

export const events=sqliteTable('events',{
  seq:integer('seq').primaryKey({autoIncrement:true}),
  scope:text('scope').notNull(), id:text('id').notNull(),
  chat:text('chat').notNull(), topic:text('topic').notNull(),
  received:integer('received').notNull(), expires:integer('expires').notNull(),
  workState:text('work_state').notNull().default('waiting'),revision:integer('revision').notNull().default(0),
  holdUntil:integer('hold_until').notNull().default(0),reaction:text('reaction'),
  status:text('status').notNull(), lease:text('lease'), retry:integer('retry'),
  attempt:integer('attempt').notNull().default(0),
  duplicates:integer('duplicates').notNull().default(0),
  editTime:integer('edit_time').notNull().default(0),
  updateNo:integer('update_no').notNull().default(0),
  msg:text('msg'), parent:text('parent'),
  route:text('route'), payload:text('payload'), preview:text('preview'),
  detail:text('detail'), peer:integer('peer').notNull().default(0),
},t=>[
  uniqueIndex('event_identity').on(t.scope,t.id),
  index('event_context').on(t.scope,t.chat,t.topic,t.msg,t.editTime,t.updateNo,t.seq),
  index('event_queue').on(t.scope,t.status,t.workState,t.received),
  index('event_recent').on(t.scope,t.seq),
  index('event_expiry').on(t.expires),
  index('event_peers').on(t.scope,t.chat,t.received).where(sql`peer=1`)
]);
export const actions=sqliteTable('actions',{
  k:text('k').primaryKey(), scope:text('scope').notNull(), event:text('event'),
  at:integer('at').notNull(), kind:text('kind').notNull(), signature:text('signature'),
  chat:text('chat'), topic:text('topic'), msg:text('msg'), parent:text('parent'), preview:text('preview'),
  outcome:text('outcome'),result:text('result'), log:text('log'), seen:integer('seen'), sent:integer('sent')
},t=>[
  uniqueIndex('sent_message').on(t.scope,t.chat,t.topic,t.msg).where(sql`msg IS NOT NULL`),
  index('action_log').on(t.scope,t.at),
  index('action_event').on(t.scope,t.event,t.at).where(sql`event IS NOT NULL`),
  index('action_expiry').on(t.at).where(sql`kind != 'send'`),
  index('log_expiry').on(t.at).where(sql`log IS NOT NULL`)
]);
export const peers=sqliteTable('peer_limits',{
  scope:text('scope').notNull(), kind:text('kind').notNull(), event:text('event').notNull(),
  peer:text('peer').notNull(), at:integer('at').notNull(), turns:integer('turns').notNull()
},t=>[
  uniqueIndex('peer_event').on(t.scope,t.kind,t.event),
  index('peer_recent').on(t.scope,t.kind,t.peer,t.at),
  index('peer_total').on(t.scope,t.kind,t.at),
  index('peer_expiry').on(t.at)
]);

export const buffer=sqliteTable('buffer',{
  slot:integer('slot').primaryKey({autoIncrement:true}),
  scope:text('scope').notNull(), source:text('source').notNull(), key:text('key').notNull(),
  expires:integer('expires').notNull()
},t=>[index('buffer_key').on(t.scope,t.source,t.key),index('buffer_expiry').on(t.expires)]);
