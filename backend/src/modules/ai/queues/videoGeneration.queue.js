import { Queue, Worker } from "bullmq";
import { getRedisConnection } from "../../../configs/redis.js";
import AdminVideoJob from "../models/adminVideoJob.model.js";
import adminVideoGenerationService from "../services/adminVideoGeneration.service.js";
import logger from "../../../common/logger.js";

export const VIDEO_QUEUE_NAME = "adminVideoGenerationQueue";
let videoQueue = null;
let videoWorker = null;

export const getVideoGenerationQueue = () => {
  if (process.env.NODE_ENV === "test") return null;
  if (!videoQueue) {
    const connection = getRedisConnection();
    videoQueue = new Queue(VIDEO_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 3_000 },
        removeOnComplete: 200,
        removeOnFail: 500,
      },
    });
  }
  return videoQueue;
};

export const enqueueAdminVideoJob = async (jobId, { queueProvider = getVideoGenerationQueue } = {}) => {
  const queue = queueProvider();
  if (!queue) {
    const error = new Error("Hàng đợi video chưa khả dụng.");
    error.code = "VIDEO_QUEUE_UNAVAILABLE";
    throw error;
  }
  const queueJob = await queue.add("renderAdminVideo", { jobId }, { jobId });
  await AdminVideoJob.updateOne({ jobId }, { $set: { queueJobId: String(queueJob.id) } });
  return { jobId, queueJobId: String(queueJob.id), status: "QUEUED" };
};

export const initVideoGenerationWorker = () => {
  if (process.env.NODE_ENV === "test" || videoWorker) return videoWorker;
  const connection = getRedisConnection();
  videoWorker = new Worker(
    VIDEO_QUEUE_NAME,
    async (job) => adminVideoGenerationService.processJob(job.data.jobId, {
      onProgress: (progress) => job.updateProgress(progress),
    }),
    { connection, concurrency: Number(process.env.AI_VIDEO_WORKER_CONCURRENCY) || 1 }
  );
  videoWorker.on("failed", (job, error) => logger.warn(`[Video Worker] Job ${job?.id} failed: ${error.message}`));
  videoWorker.on("error", (error) => logger.warn(`[Video Worker] Worker warning: ${error.message}`));
  return videoWorker;
};
