import { Queue } from "bullmq";
import { getRedisConnection } from "../configs/redis.js";

let emailQueueInstance = null;

export const getEmailQueue = () => {
  if (!emailQueueInstance) {
    const connection = getRedisConnection();
    emailQueueInstance = new Queue("emailQueue", {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
      },
    });
  }
  return emailQueueInstance;
};

export const closeEmailQueue = async () => {
  if (!emailQueueInstance) return;
  const q = emailQueueInstance;
  emailQueueInstance = null;
  await q.close().catch(() => {});
};

export const addEmailJob = async (email, otp) => {
  await getEmailQueue().add("sendOTPEmail", { email, otp });
};

export const addOrderThankYouEmailJob = async (email, orderDetails) => {
  await getEmailQueue().add("sendOrderThankYouEmail", { email, orderDetails });
};
