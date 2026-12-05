// Vite's ?raw import, which the data route tests use to read the migrations-demo/ SQL files as text.
declare module "*.sql?raw" {
  const sql: string;
  export default sql;
}
