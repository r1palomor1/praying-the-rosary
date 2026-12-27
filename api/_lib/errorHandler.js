/** What went wrong goes to the log of the server. The app only gets a code. */
export function handleAPIError(error) {
  const errMsg = error.message ? error.message : String(error);
  console.error("API Context Error Details: ", errMsg);
  // Log the stack trace natively to Vercel logs
  if (error.stack) {
    console.error("API Context Stack: ", error.stack);
  }
}
