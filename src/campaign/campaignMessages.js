const plural = (count, singular, multiple = `${singular}s`) => `${count} ${count === 1 ? singular : multiple}`;

export const campaignMessages = {
  draftSaved: 'Campaign draft saved successfully.',
  changesSaved: 'Campaign changes saved successfully. The recipient list has been updated.',
  sending: (channels, count) => `Sending ${channels.join(' and ')} messages to ${plural(count, 'customer')}.`,
  sent: (channels, count) => `${channels.join(' and ')} messages sent successfully to ${plural(count, 'customer')}.`,
  partialFailure: (channels, sent, failed) => `${channels.join(' and ')} sending completed: ${plural(sent, 'message')} sent successfully, but ${plural(failed, 'message')} could not be sent. Review Failed Customers for details.`,
  allFailed: channels => `No ${channels.join(' or ')} messages were sent. Check the customer phone numbers and ${channels.join(' and ')} configuration, then try again.`,
  failureReason: error => {
    const message = String(error?.message || error || '').toLowerCase();
    if (error?.status === 401 || message.includes('session') || message.includes('authentication')) return 'Messaging session expired or authentication failed.';
    if (message.includes('phone') || message.includes('mobile') || message.includes('number') || message.includes('recipient') || message.includes('invalid')) return 'Invalid phone number format.';
    if (message.includes('whatsapp')) return 'WhatsApp provider rejected the message.';
    if (message.includes('sms')) return 'SMS provider rejected the message.';
    return 'The messaging provider could not send this message.';
  }
};
