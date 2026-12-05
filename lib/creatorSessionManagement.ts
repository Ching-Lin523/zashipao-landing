import { bookingError } from './bookingErrors';

export function creatorManagementError(message: string) {
  return ({PARTICIPANTS_CHANGED:'報名人數已變動，請重新確認後再操作。',HAS_PARTICIPANTS:'已有其他人報名，不能修改時間。',SESSION_STARTED:'場次已開始，不能修改時間。',NOT_CREATOR:'只有開房者可以操作。',INVALID_START:'請選擇未來 12 週內的時間。',SESSION_ENDED:'場次已結束或取消。'} as Record<string,string>)[message] ?? bookingError(message);
}
export function creatorExitCopy(others: number, hosted: boolean, started: boolean) {
  if (!started && others===0) return '確定取消這場場次？目前只有你報名，取消後不再開放預約。待辦事項會保留。';
  return `確定退出場次？${hosted ? '退出後，這場將改為安靜房。' : ''}其他人的預約會保留，你的名額會釋出。`;
}
