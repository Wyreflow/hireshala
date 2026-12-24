import mongoose from "mongoose";

if (process.env.SKIP_DB_CONNECTION !== "false") {
  mongoose.set("bufferTimeoutMS", 25);
  mongoose.plugin((schema) => {
    schema.set("bufferTimeoutMS", 25);
  });
}
