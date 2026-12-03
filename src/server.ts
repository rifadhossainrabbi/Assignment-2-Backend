import app from './app';
import config from './config';
import { initDB } from './db';

const main = async (): Promise<void> => {
  await initDB();

  app.listen(config.port, () => {
    console.log(`The server is running on the port ${config.port}`);
  });
};

main();
