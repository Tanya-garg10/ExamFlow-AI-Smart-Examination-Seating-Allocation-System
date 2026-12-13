import 'dotenv/config';
import { loadDemoData } from './seed';
import { dbFilePath } from './db';

const result = loadDemoData();
console.log(`Demo data loaded into ${dbFilePath()}`);
console.log(
  `  students=${result.students} halls=${result.halls} invigilators=${result.invigilators} examinations=${result.examinations} allocations=${result.allocations} duties=${result.duties}`,
);
