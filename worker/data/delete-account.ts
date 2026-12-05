// Delete account (issue #83): every statement that deletes one user and everything they posted, for one db.batch().
// D1 runs a batch as a single transaction, so either all of it happens or none of it does. Better Auth's tables
// (migrations-demo/0002_better_auth.sql) are in the same database as the app's (0001_demo_data.sql), so the user row,
// their sessions, and their Google account link go in the same batch. Better Auth's own deleteUser isn't used: it
// would delete the account on its own, outside this transaction.
//
// It is all SQL, with no read first: each statement sees what the ones before it did, so the handover of a rabble
// and the choice of what to delete happen inside the transaction, and nothing can change between a read and the
// writes. Order matters, because several of the app's columns point at "user" with ON DELETE CASCADE:
//   1. Problems the user reported first, that someone else also reported, pass to the next earliest report, with
//      that report's description and location (the user's location detail and phone position are cleared). Done
//      first, since problems.reported_by cascades: deleting the user would otherwise take the whole problem, other
//      people's reports included. The same goes for rabbles.started_by.
//   2. Problems left with no one else's report go, with their joins, rabble, and problem updates.
//   3. Campaigns the user started go, with their joins and comments. Then the user's own joins, campaign comments,
//      and reports.
//   4. Photos the user uploaded go, unless something that stays still shows one. Done before the user row, since
//      photos.uploaded_by is ON DELETE SET NULL and would no longer say whose a photo was.
//   5. Their sessions, their Google account link, and the user row.
//
// Problem updates carry no author, so on a problem that keeps going they stay.

/** Photos the user uploaded. `?1` is the user id in every statement. */
const THEIR_PHOTOS = "SELECT id FROM photos WHERE uploaded_by = ?1";

/** Someone else's report on the problem in the outer query, with a photo of its own (not one the user uploaded). */
const OTHER_REPORT_WITH_OWN_PHOTO = `
  FROM reports r
  WHERE r.problem_id = problems.id AND r.user_id <> ?1 AND r.photo_id NOT IN (${THEIR_PHOTOS})
  ORDER BY r.filed_at, r.id`;

/** A problem that has no report but the user's, so it goes. Only problems the user reported or filed on. */
const PROBLEM_GOES = `
  (problems.reported_by = ?1 OR problems.id IN (SELECT problem_id FROM reports WHERE user_id = ?1))
  AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.problem_id = problems.id AND r.user_id <> ?1)`;

const PROBLEMS_THAT_GO = `SELECT id FROM problems WHERE ${PROBLEM_GOES}`;

export function deleteAccountStatements(db: D1Database, userId: string): D1PreparedStatement[] {
  const sql = [
    // 1. The rabble passes to the next earliest report: its reporter becomes the one who reported it first, and the
    // problem's description and location become that report's, so nothing the user wrote stays under someone else's
    // name. Reports don't keep a location detail or a phone position, so those are cleared rather than left as the
    // user's.
    `UPDATE problems
     SET (reported_by, description, location) = (
           SELECT r.user_id, r.description, r.location FROM reports r WHERE r.problem_id = problems.id AND r.user_id <> ?1
           ORDER BY r.filed_at, r.id LIMIT 1),
         location_detail = NULL, latitude = NULL, longitude = NULL
     WHERE reported_by = ?1 AND EXISTS (SELECT 1 FROM reports r WHERE r.problem_id = problems.id AND r.user_id <> ?1)`,
    // A problem showing the user's photo takes the photo of the next earliest report that has one of its own. If every
    // remaining report reused the user's photo, there is no other photo to show, so it keeps that one.
    `UPDATE problems
     SET photo_id = (SELECT r.photo_id ${OTHER_REPORT_WITH_OWN_PHOTO} LIMIT 1)
     WHERE photo_id IN (${THEIR_PHOTOS}) AND EXISTS (SELECT 1 ${OTHER_REPORT_WITH_OWN_PHOTO})`,
    // Someone else's report that chose the rabble's photo, when that was the user's, now shows the rabble's new photo.
    `UPDATE reports
     SET photo_id = (SELECT p.photo_id FROM problems p WHERE p.id = reports.problem_id)
     WHERE user_id <> ?1 AND uses_rabble_photo = 1 AND photo_id IN (${THEIR_PHOTOS})
       AND (SELECT p.photo_id FROM problems p WHERE p.id = reports.problem_id) NOT IN (${THEIR_PHOTOS})`,
    // A rabble the user started passes to its problem's reporter (after the handover above), so it keeps its joins.
    `UPDATE rabbles
     SET started_by = (SELECT p.reported_by FROM problems p WHERE p.id = rabbles.problem_id)
     WHERE started_by = ?1 AND (SELECT p.reported_by FROM problems p WHERE p.id = rabbles.problem_id) <> ?1`,

    // 2. Problems left with only the user's reports. The problem row goes before the user's reports, since which
    // problems go is worked out from those reports; its reports go with it (reports.problem_id cascades).
    `DELETE FROM problem_updates WHERE problem_id IN (${PROBLEMS_THAT_GO})`,
    `DELETE FROM rabble_members WHERE rabble_id IN (${PROBLEMS_THAT_GO})`,
    `DELETE FROM rabbles WHERE problem_id IN (${PROBLEMS_THAT_GO})`,
    `DELETE FROM problems WHERE ${PROBLEM_GOES}`,

    // 3. Campaigns they started, with everyone's joins and comments on them; then their own joins, comments, reports.
    "DELETE FROM campaign_comments WHERE campaign_id IN (SELECT id FROM campaigns WHERE started_by = ?1)",
    "DELETE FROM campaign_members WHERE campaign_id IN (SELECT id FROM campaigns WHERE started_by = ?1)",
    "DELETE FROM campaigns WHERE started_by = ?1",
    "DELETE FROM campaign_comments WHERE user_id = ?1",
    "DELETE FROM campaign_members WHERE user_id = ?1",
    "DELETE FROM rabble_members WHERE user_id = ?1",
    "DELETE FROM reports WHERE user_id = ?1",

    // 4. Their photos, except one something that stays still shows.
    `DELETE FROM photos
     WHERE uploaded_by = ?1
       AND NOT EXISTS (SELECT 1 FROM problems WHERE photo_id = photos.id)
       AND NOT EXISTS (SELECT 1 FROM reports WHERE photo_id = photos.id)
       AND NOT EXISTS (SELECT 1 FROM campaigns WHERE photo_id = photos.id)
       AND NOT EXISTS (SELECT 1 FROM problem_updates WHERE photo_id = photos.id)`,

    // 5. Better Auth's rows: sessions, the Google account link, then the user.
    'DELETE FROM "session" WHERE "userId" = ?1',
    'DELETE FROM "account" WHERE "userId" = ?1',
    'DELETE FROM "user" WHERE id = ?1',
  ];
  return sql.map((statement) => db.prepare(statement).bind(userId));
}
