var e=.02;function t(e,t,n){return isFinite(e)?Math.min(n,Math.max(t,e)):0}function n(e){let t=e%360;return t>180&&(t-=360),t<=-180&&(t+=360),t}function r(e,n,r,i){return t(e?e[n]:0,r,i)}function i(e,t){return{x:e,y:t,heading:0,vLeft:0,vRight:0,wheelAngle:0}}var a=.25;function o(n,r,i,o,s){let c=1-Math.exp(-.02/a);n.vLeft+=(r*3*o-n.vLeft)*c,n.vRight+=(i*3*s-n.vRight)*c;let l=(n.vLeft+n.vRight)/2,u=t((n.vLeft-n.vRight)/.6,-2.5,2.5);return n.heading+=u*e,n.x+=Math.cos(n.heading)*l*e,n.y+=Math.sin(n.heading)*l*e,n.wheelAngle+=l*e*4,{speed:l,omega:u}}function s(e,t,n){e.fillStyle=`#16261a`,e.fillRect(0,0,t,n),e.strokeStyle=`rgba(148, 163, 184, 0.10)`,e.lineWidth=1,e.beginPath();for(let r=40;r<t;r+=40)e.moveTo(r,0),e.lineTo(r,n);for(let r=40;r<n;r+=40)e.moveTo(0,r),e.lineTo(t,r);e.stroke(),e.strokeStyle=`rgba(226, 232, 240, 0.45)`,e.lineWidth=2,e.strokeRect(8,8,t-16,n-16)}function c(e,t,n,r){e.fillStyle=`rgba(2, 6, 23, 0.80)`,e.fillRect(0,n-26,t,26),e.fillStyle=`#e2e8f0`,e.font=`13px sans-serif`,e.textAlign=`left`,e.fillText(r,12,n-8)}function l(e,t,n,r,i){let a=i;e.save(),e.translate(t,n),e.fillStyle=`rgba(0, 0, 0, 0.4)`,e.beginPath(),e.ellipse(3,5,a*.62,a*.42,0,0,Math.PI*2),e.fill(),e.rotate(r),e.fillStyle=`#2563eb`,e.fillRect(-a/2,-a*.38,a,a*.76),e.fillStyle=`#1f2937`,e.fillRect(-a/2+3,-a*.38+3,a-6,a*.76-6),e.strokeStyle=`rgba(255, 255, 255, 0.25)`,e.lineWidth=1,e.strokeRect(-a/2+3,-a*.38+3,a-6,a*.76-6),e.fillStyle=`#0a0a0a`;let o=a*.3,s=a*.34;e.fillRect(-o-5,-s-3,10,6),e.fillRect(o-5,-s-3,10,6),e.fillRect(-o-5,s-3,10,6),e.fillRect(o-5,s-3,10,6),e.fillStyle=`#f5a623`,e.beginPath(),e.moveTo(a/2-2,0),e.lineTo(a/2-12,-6),e.lineTo(a/2-12,6),e.closePath(),e.fill(),e.restore()}function u(e,t,n,r,i,a){e.save(),e.strokeStyle=a?`#22c55e`:`#f97316`,e.lineWidth=3,e.beginPath(),e.arc(t,n,r,0,Math.PI*2),e.stroke(),e.fillStyle=a?`#86efac`:`#fdba74`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(i,t,n-r-6),e.restore()}function d(e,t,n,r,i,a){let o=t-40,s=(e-60)/(r-n),c=(o-24)/(a-i),l=Math.min(s,c),u=30+(e-60-l*(r-n))/2,d=24+(o-24-l*(a-i))/2;return{px:e=>u+(e-n)*l,py:e=>d+(e-i)*l,scale:l}}var f=.15,p={lessonId:`wpilib-2`,goal:`讓機器人直行 3 公尺，停在目標線 ±0.15 公尺內並穩定停下（限時 10 秒）。衝出練習區（超過 5m 或倒退超過 1m）直接失敗。`,apiDoc:[`DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離由 SmartDashboard.getNumber("TargetDistance", 3) 讀取（3 公尺）`,`encoder.getDistance() 已走公尺、encoder.getRate() 速度 m/s（starter 已 setDistancePerPulse 換算）`,`輸出：leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s）；右馬達須 setInverted(true)（starter 建構子已做），DifferentialDrive 不會自動反轉右側`,`馬達有慣性：power 歸零後還會滑行；左右馬達有約 ±0.5% 小偏差，同輸出會微微偏航（本課驗收只看前進距離）`,`驗收：停在目標 ±0.15 公尺內且速度 < 0.08 m/s 持續 0.5 秒；衝出 -1..5m 失敗`],sensorNames:[`distanceToTarget`,`speed`],outputFields:[`leftPower`,`rightPower`],starter:`// 任務：直行 3 公尺，停在目標線 ±0.15 公尺內
double leftPower = 0;
double rightPower = 0;

double calculate(double distanceToTarget, double speed) {
  // TODO 1：依 distanceToTarget 決定 power 大小（越接近目標越小，避免衝過頭）
  // TODO 2：考慮 speed 與慣性滑行，適時減速；左右給相同輸出保持直行
  // TODO 3：把 power 夾在 -1～1 之間，寫入 leftPower 與 rightPower
  return 0;
}`,hint:`比例控制就夠：error = TargetDistance - encoder.getDistance()，power 約 error * 0.55 - encoder.getRate() * 0.12（夾 ±0.85），左右馬達給相同輸出。一直給固定 power 不停，會衝出練習區失敗。`,timeoutSec:10,create(){let t=i(0,0),n=0,a=0,u=0,m=Math.round(p.timeoutSec/e),h=()=>`距離目標 `+(3-t.x).toFixed(2)+` m　速度 `+n.toFixed(2)+` m/s　時間 `+(a*e).toFixed(1)+` / `+p.timeoutSec+` s`;return{sensors(){return{distanceToTarget:3-t.x,speed:n}},step(i){let s=r(i,`leftPower`,-1,1),c=r(i,`rightPower`,-1,1);n=o(t,s,c,.995,1.005).speed,a+=1;let l=3-t.x;u=Math.abs(l)<=f&&Math.abs(n)<.08?u+1:0;let d={timeSec:a*e,error:l,position:t.x};return u>=25?{done:!0,passed:!0,message:`停在目標線 `+Math.abs(l).toFixed(2)+` 公尺內，馬達控制成功！`,metrics:d}:t.x>5||t.x<-1?{done:!0,passed:!1,message:`衝出練習區（位置 `+t.x.toFixed(2)+` m）——接近目標要減速並適時停下。`,metrics:d}:a>=m?{done:!0,passed:!1,message:`10 秒到，離目標還有 `+l.toFixed(2)+` 公尺，未穩定停在 ±0.15 公尺內。`,metrics:d}:{done:!1,passed:!1,message:``,metrics:d}},draw(e,n,r){s(e,n,r);let i=d(n,r,-.6,5.2,-1.4,1.4);e.fillStyle=`rgba(249, 115, 22, 0.20)`,e.fillRect(i.px(2.85),i.py(-1.1),f*2*i.scale,2.2*i.scale),e.strokeStyle=`#f97316`,e.lineWidth=3,e.beginPath(),e.moveTo(i.px(3),i.py(-1.1)),e.lineTo(i.px(3),i.py(1.1)),e.stroke(),e.fillStyle=`#fdba74`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(`目標 3m`,i.px(3),i.py(-1.1)-6),e.strokeStyle=`rgba(226, 232, 240, 0.5)`,e.lineWidth=2,e.beginPath(),e.moveTo(i.px(0),i.py(-1.1)),e.lineTo(i.px(0),i.py(1.1)),e.stroke(),l(e,i.px(t.x),i.py(t.y),t.heading,42),c(e,n,r,h())},statusText:h}}},m=[{x:2,y:0},{x:3.5,y:1.5},{x:5,y:0}],h=.35,g={lessonId:`wpilib-3`,goal:`寫 Arcade Drive 混控：模擬駕駛會推 Xbox 搖桿依序前往 3 個路徑點，你用 DifferentialDrive.arcadeDrive 把搖桿值換成左右馬達輸出，依序進入每個路徑點 0.35 公尺內（限時 25 秒）。`,apiDoc:[`DriveSubsystem.periodic() 每 20ms 被呼叫一次；模擬駕駛推 XboxController(0) 依序前往 3 個路徑點，你寫混控`,`真 WPILib 慣例：controller.getLeftY() 上推為負值（前進量 = -getLeftY()）、getRightX() 右推為正值；搖桿有約 ±0.04 抖動，記得 MathUtil.applyDeadband 死區`,`drive.arcadeDrive(xSpeed, zRotation, squareInputs)：zRotation 正值逆時針（向左轉），想向右轉要給負值；兩參數版本預設 squareInputs=true`,`輔助資訊：SmartDashboard 的 Distance（到目前路徑點距離 m）、HeadingError（夾角，正值路徑點在左邊/逆時針）、WaypointIndex`,`驗收：依序進入 3 個路徑點 0.35 公尺內（限時 25 秒）`],sensorNames:[`joyY`,`joyX`,`distance`,`headingError`],outputFields:[`leftPower`,`rightPower`],starter:`// 任務：Arcade Drive 混控，依序到 3 個路徑點
double leftPower = 0;
double rightPower = 0;

double calculate(double joyY, double joyX, double distance, double headingError) {
  // TODO 1：死區——|joyY|、|joyX| 小於約 0.05 時視為 0，避免搖桿抖動讓車亂動
  // TODO 2：混控——想向右轉（joyX 正）時哪一邊輪子要比較快？
  // TODO 3：正規化——左右任一超過 1 時，兩邊同除以較大者，再寫入欄位
  return 0;
}`,hint:`前進量 = -controller.getLeftY()、右轉量 = controller.getRightX()，兩者先 MathUtil.applyDeadband(..., 0.05)，再 drive.arcadeDrive(前進量, -右轉量, false)。zRotation 符號寫反（給 +右轉量）會越轉越偏，永遠到不了路徑點。`,timeoutSec:25,create(){let a=i(0,0),f=0,p=0,_=Math.round(g.timeoutSec/e),v=()=>{let e=m[Math.min(p,m.length-1)],r=e.x-a.x,i=e.y-a.y,o=Math.hypot(r,i),s=n((Math.atan2(i,r)-a.heading)*180/Math.PI),c=t(o/2,0,.8);c*=t(Math.cos(s*Math.PI/180),.1,1);let l=t(s*.015,-.6,.6),u=Math.sin(f*.9)*.04;return c=t(c+u,-1,1),l=t(l+Math.cos(f*1.1)*.04,-1,1),{joyY:c,joyX:l,distance:o,headingError:s}},y=()=>`路徑點 `+Math.min(p+1,3)+` / 3　距離 `+v().distance.toFixed(2)+` m　時間 `+(f*e).toFixed(1)+` / `+g.timeoutSec+` s`;return{sensors(){let e=v();return{joyY:e.joyY,joyX:e.joyX,distance:e.distance,headingError:e.headingError}},step(t){let n=r(t,`leftPower`,-1,1),i=r(t,`rightPower`,-1,1);o(a,n,i,.99,1.01),f+=1;let s=m[p];s&&Math.hypot(s.x-a.x,s.y-a.y)<=h&&(p+=1);let c={timeSec:f*e,waypointsReached:p};return p>=m.length?{done:!0,passed:!0,message:`3 個路徑點全部到達，Arcade Drive 混控正確！`,metrics:c}:f>=_?{done:!0,passed:!1,message:`25 秒到，只到達 `+p+` / 3 個路徑點——檢查混控符號（右轉時左輪要比較快）。`,metrics:c}:{done:!1,passed:!1,message:``,metrics:c}},draw(e,t,n){s(e,t,n);let r=d(t,n,-.6,5.8,-1.8,2.4);e.strokeStyle=`rgba(245, 166, 35, 0.45)`,e.lineWidth=2,e.setLineDash([6,5]),e.beginPath(),e.moveTo(r.px(0),r.py(0));for(let t of m)e.lineTo(r.px(t.x),r.py(t.y));e.stroke(),e.setLineDash([]),m.forEach((t,n)=>{u(e,r.px(t.x),r.py(t.y),h*r.scale,`路徑點 `+(n+1),n<p)}),l(e,r.px(a.x),r.py(a.y),a.heading,42),c(e,t,n,y())},statusText:y}}},_=2.5,v=.05,y=Math.PI*.1524/17305.6,b={lessonId:`sensors-1`,goal:`只用編碼器 tick 數控制：開 2.5 公尺，停在 ±0.05 公尺內並穩定停下（限時 12 秒）。衝出練習區（超過 4m 或倒退超過 0.5m）直接失敗。`,apiDoc:[`DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離 SmartDashboard.getNumber("TargetDistance", 2.5)`,`encoder.get() 累計 tick（向前為正）；常數：2048 tick/馬達轉、輪徑 0.1524 m（6 吋）、齒輪比 8.45，輪子一圈走 Math.PI * 0.1524 公尺`,`輸出：leftMotor.set(power) / rightMotor.set(power)（-1~1，正值向前，1 約穩態 3 m/s，有慣性滑行）；右馬達須 setInverted(true)`,`驗收：實際位置離 2.5m ≤ 0.05m 且速度 < 0.05 m/s 持續 0.5 秒；衝出 -0.5..4m 失敗`],sensorNames:[`encoderTicks`,`targetMeters`],outputFields:[`power`],starter:`// 任務：用編碼器 tick 換算距離，開 2.5 公尺停在 ±0.05 公尺內
double power = 0;

double calculate(double encoderTicks, double targetMeters) {
  // TODO 1：把 encoderTicks 換算成已走公尺數
  //         常數：2048 tick/轉、輪徑 0.1524 m、齒輪比 8.45
  //         提示：輪子一圈走 Math.PI * 0.1524 公尺，馬達要轉 8.45 圈
  // TODO 2：誤差 = targetMeters - 已走距離，依誤差給 power（越接近越小）
  // TODO 3：power 夾在 -1～1 後寫入欄位
  return 0;
}`,hint:`每 tick 距離 = π×0.1524/(2048×8.45) ≈ 0.0000277 m，2.5m 約 9 萬 tick。power 用誤差 × 0.6 左右（夾 ±0.7）。忘記除齒輪比會以為走很遠、提早停在約 0.3m 處。`,timeoutSec:12,create(){let t=0,n=0,i=0,a=0,o=Math.round(b.timeoutSec/e),u=()=>`編碼器 `+Math.round(t/y)+` tick　位置 `+t.toFixed(2)+` / 2.5 m　時間 `+(i*e).toFixed(1)+` / `+b.timeoutSec+` s`;return{sensors(){return{encoderTicks:Math.round(t/y),targetMeters:_}},step(s){let c=r(s,`power`,-1,1),l=1-Math.exp(-.02/.3);n+=(c*3-n)*l,t+=n*e,i+=1;let u=_-t;a=Math.abs(u)<=v&&Math.abs(n)<.05?a+1:0;let d={timeSec:i*e,error:u,position:t,encoderTicks:Math.round(t/y)};return a>=25?{done:!0,passed:!0,message:`停在 `+t.toFixed(2)+` 公尺（誤差 `+Math.abs(u).toFixed(3)+` m），編碼器換算正確！`,metrics:d}:t>4||t<-.5?{done:!0,passed:!1,message:`衝出練習區（位置 `+t.toFixed(2)+` m）——檢查換算與減速。`,metrics:d}:i>=o?{done:!0,passed:!1,message:`12 秒到，停在 `+t.toFixed(2)+` 公尺，離目標 `+u.toFixed(2)+` 公尺——常見原因是換算漏了齒輪比 8.45。`,metrics:d}:{done:!1,passed:!1,message:``,metrics:d}},draw(e,n,r){s(e,n,r);let i=d(n,r,-.6,4.4,-1.2,1.2);e.fillStyle=`rgba(249, 115, 22, 0.20)`,e.fillRect(i.px(2.45),i.py(-.9),v*2*i.scale,1.8*i.scale),e.strokeStyle=`#f97316`,e.lineWidth=3,e.beginPath(),e.moveTo(i.px(_),i.py(-.9)),e.lineTo(i.px(_),i.py(.9)),e.stroke(),e.fillStyle=`#fdba74`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(`目標 2.5m`,i.px(_),i.py(-.9)-6),e.fillStyle=`rgba(226, 232, 240, 0.7)`,e.font=`10px sans-serif`;for(let t=0;t<=4;t+=.5)e.fillText(t.toFixed(1),i.px(t),i.py(.95));l(e,i.px(t),i.py(0),0,42),c(e,n,r,u())},statusText:u}}},x=-170,S=170,C=2,w=60,T={lessonId:`sensors-3`,goal:`用陀螺儀轉向：起始角度 170 度（逆時針為正），轉到 -170 度（±2 度）並穩定 0.5 秒（限時 10 秒）。必須走最短路徑（逆時針 20 度）：總轉角超過 60 度直接失敗（繞遠路不算過）。`,apiDoc:[`DriveSubsystem.periodic() 每 20ms 被呼叫一次；起始角度 170 度，目標 SmartDashboard.getNumber("TargetAngle", -170)`,`真 WPILib 慣例：gyro.getAngle()（ADIS16470_IMU）逆時針為正，範圍 -180~180（轉過 180 會跳到 -180）；gyro.getRate() 角速度（逆時針正）`,`drive.arcadeDrive(0, zRotation, false)：zRotation 正值逆時針（向左轉），1 約 120 度/秒，有慣性`,`關鍵：誤差 = 目標 - 目前角度 可能算出 -340 度，但最短路徑是逆時針 20 度；誤差先正規化到 -180~180（while 加減 360 或 MathUtil.inputModulus）`,`驗收：|正規化誤差| ≤ 2 度持續 0.5 秒，且總轉角 ≤ 60 度（繞遠路失敗）`],sensorNames:[`gyroDeg`,`targetDeg`],outputFields:[`turn`],starter:`// 任務：從 -170 度轉到 170 度，走最短路徑（向左 20 度）
double turn = 0;

double calculate(double gyroDeg, double targetDeg) {
  // TODO 1：誤差 error = targetDeg - gyroDeg
  // TODO 2：把 error 正規化到 -180～180（用 while 迴圈加減 360）
  // TODO 3：turn 依 error 比例計算（error 正值向右轉），夾在 -1～1 寫入欄位
  return 0;
}`,hint:`正規化：while (error > 180) error -= 360; while (error < -180) error += 360; 之後 z = error × 0.03 左右（夾 ±0.7），arcadeDrive(0, z, false)。沒正規化時 error = -340，會順時針繞一大圈，總轉角超限失敗。`,timeoutSec:10,create(){let t=x,i=0,a=0,o=0,u=0,d=Math.round(T.timeoutSec/e),f=()=>n(S-t),p=()=>`陀螺儀 `+t.toFixed(1)+` 度　目標 170 度　誤差 `+f().toFixed(1)+` 度　總轉角 `+a.toFixed(0)+` 度`;return{sensors(){return{gyroDeg:t,targetDeg:S}},step(s){let c=r(s,`turn`,-1,1),l=1-Math.exp(-.02/.2);i+=(c*120-i)*l;let p=i*e;t=n(t+p),a+=Math.abs(p),o+=1;let m=f();u=Math.abs(m)<=C&&Math.abs(i)<5?u+1:0;let h={timeSec:o*e,error:m,totalRotationDeg:a};return a>w?{done:!0,passed:!1,message:`總轉角已超過 60 度（繞遠路）——誤差要先正規化到 -180～180，最短只要向左轉 20 度。`,metrics:h}:u>=25?{done:!0,passed:!0,message:`轉到 `+t.toFixed(1)+` 度並穩定，總轉角 `+a.toFixed(0)+` 度，角度正規化正確！`,metrics:h}:o>=d?{done:!0,passed:!1,message:`10 秒到，目前 `+t.toFixed(1)+` 度，誤差 `+m.toFixed(1)+` 度，未穩定在 ±2 度內。`,metrics:h}:{done:!1,passed:!1,message:``,metrics:h}},draw(e,n,r){s(e,n,r);let i=n/2,a=(r-26)/2,o=Math.min(n,r-26)*.36;e.strokeStyle=`rgba(226, 232, 240, 0.35)`,e.lineWidth=2,e.beginPath(),e.arc(i,a,o,0,Math.PI*2),e.stroke(),e.fillStyle=`rgba(226, 232, 240, 0.7)`,e.font=`11px sans-serif`,e.textAlign=`center`;for(let t=-180;t<180;t+=30){let n=t*Math.PI/180,r=i+Math.cos(n)*(o-8),s=a+Math.sin(n)*(o-8),c=i+Math.cos(n)*o,l=a+Math.sin(n)*o;e.strokeStyle=`rgba(226, 232, 240, 0.4)`,e.lineWidth=1,e.beginPath(),e.moveTo(r,s),e.lineTo(c,l),e.stroke(),e.fillText(String(t),i+Math.cos(n)*(o+16),a+Math.sin(n)*(o+16)+4)}let u=S*Math.PI/180;e.strokeStyle=`#f97316`,e.lineWidth=3,e.beginPath(),e.moveTo(i,a),e.lineTo(i+Math.cos(u)*o,a+Math.sin(u)*o),e.stroke(),e.fillStyle=`#fdba74`,e.font=`bold 12px sans-serif`,e.fillText(`目標 170°`,i+Math.cos(u)*(o+34),a+Math.sin(u)*(o+34)),l(e,i,a,t*Math.PI/180,46),c(e,n,r,p())},statusText:p}}},E=4,D=.03,O=.25,k={lessonId:`sensors-2`,goal:`寫位置 PID：開到 4 公尺，停在 ±0.03 公尺內穩定 0.5 秒，過衝不得超過 0.3 公尺（位置不可超過 4.3m），限時 12 秒。地面是斜坡，不加 I 項會停在目標前約 0.1 公尺處。`,apiDoc:[`DriveSubsystem.periodic() 每 20ms 被呼叫一次；目標距離 SmartDashboard.getNumber("TargetDistance", 4)`,`encoder.getDistance() 位置 m、encoder.getRate() 速度 m/s（starter 已換算）；可用 edu.wpi.first.math.controller.PIDController，或手刻 PID（欄位保存 integral）`,`輸出：leftMotor.set(power) / rightMotor.set(power) 或 drive.arcadeDrive(power, 0, false)（-1~1，1 約穩態 3.2 m/s）`,`斜坡擾動：power = 0 時會以約 0.25 m/s 向後滑，純 P 有約 0.1m 穩態誤差，必須用 I 項消除；D 項（用速度）抑制過衝`,`驗收：停在 4m ±0.03m 內穩定 0.5 秒，過衝 ≤ 0.3m（位置不可超過 4.3m）`],sensorNames:[`position`,`target`,`velocity`],outputFields:[`power`],starter:`// 任務：位置 PID 開到 4 公尺，停在 ±0.03 公尺內、過衝 < 0.3 公尺
double integral = 0;
double power = 0;

double calculate(double position, double target, double velocity) {
  double error = target - position;
  // TODO 1：integral 累加 error * 0.02，並夾在合理範圍（防 windup）
  // TODO 2：power = Kp*error + Ki*integral - Kd*velocity（D 項用速度煞車）
  // TODO 3：power 夾在 -1～1 後寫入欄位
  return 0;
}`,hint:`量級參考：Kp 約 0.6、Ki 約 0.15、Kd 約 0.12（power = Kp*error + Ki*integral - Kd*encoder.getRate()，integral 夾 ±1），或用 PIDController(0.5, 0.12, 0.1) 並 setIntegratorRange。沒 I 項會因斜坡停在目標前約 0.1m；Kp 太大或沒 D 項會過衝超過 0.3m。`,timeoutSec:12,create(){let t=0,n=0,i=0,a=0,o=0,u=Math.round(k.timeoutSec/e),f=()=>`位置 `+t.toFixed(2)+` / 4 m　速度 `+n.toFixed(2)+` m/s　最大過衝 `+Math.max(0,i-E).toFixed(2)+` m　時間 `+(a*e).toFixed(1)+` / `+k.timeoutSec+` s`;return{sensors(){return{position:t,target:E,velocity:n}},step(s){let c=r(s,`power`,-1,1),l=1-Math.exp(-.02/.35);n+=(c*3.2-O-n)*l,t+=n*e,t>i&&(i=t),a+=1;let d=E-t;o=Math.abs(d)<=D&&Math.abs(n)<.08?o+1:0;let f={timeSec:a*e,error:d,position:t,overshoot:Math.max(0,i-E)};return t>4.3?{done:!0,passed:!1,message:`過衝超過 0.3 公尺（位置 `+t.toFixed(2)+` m）——降低 Kp 或加大 Kd 用速度煞車。`,metrics:f}:t<-1?{done:!0,passed:!1,message:`倒退衝出練習區——檢查 PID 符號。`,metrics:f}:o>=25?{done:!0,passed:!0,message:`停在 `+t.toFixed(3)+` 公尺，過衝 `+f.overshoot.toFixed(2)+` 公尺，PID 調整成功！`,metrics:f}:a>=u?{done:!0,passed:!1,message:`12 秒到，位置 `+t.toFixed(2)+` 公尺（誤差 `+d.toFixed(2)+` m）——斜坡上純 P 會有穩態誤差，需要 I 項消除。`,metrics:f}:{done:!1,passed:!1,message:``,metrics:f}},draw(e,n,r){s(e,n,r);let i=d(n,r,-.6,5.2,-1.2,1.2);e.strokeStyle=`rgba(148, 163, 184, 0.6)`,e.lineWidth=2,e.beginPath(),e.moveTo(i.px(-.4),i.py(.55)),e.lineTo(i.px(5),i.py(.25)),e.stroke(),e.fillStyle=`rgba(148, 163, 184, 0.9)`,e.font=`11px sans-serif`,e.textAlign=`left`,e.fillText(`斜坡（會向後滑）`,i.px(.1),i.py(.75)),e.fillStyle=`rgba(34, 197, 94, 0.20)`,e.fillRect(i.px(3.97),i.py(-.9),D*2*i.scale,1.8*i.scale),e.strokeStyle=`#22c55e`,e.lineWidth=3,e.beginPath(),e.moveTo(i.px(E),i.py(-.9)),e.lineTo(i.px(E),i.py(.9)),e.stroke(),e.strokeStyle=`#ef4444`,e.setLineDash([5,4]),e.beginPath(),e.moveTo(i.px(4.3),i.py(-.9)),e.lineTo(i.px(4.3),i.py(.9)),e.stroke(),e.setLineDash([]),e.fillStyle=`#86efac`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(`目標 4m`,i.px(E),i.py(-.9)-6),e.fillStyle=`#fca5a5`,e.fillText(`過衝上限`,i.px(4.3),i.py(.95)),l(e,i.px(t),i.py(0),0,42),c(e,n,r,f())},statusText:f}}};function A(e,t,n,r){e.save(),e.fillStyle=`#facc15`,e.beginPath(),e.arc(t,n,r,0,Math.PI*2),e.fill(),e.strokeStyle=`#a16207`,e.lineWidth=2,e.stroke(),e.strokeStyle=`rgba(161, 98, 7, 0.55)`,e.lineWidth=1,e.beginPath(),e.arc(t,n,r*.62,0,Math.PI*2),e.stroke(),e.restore()}var j=3500;function M(e,n){let r=Math.max(0,n*473-90),i=1-Math.exp(-.02/.35);return t(e+(r-e)*i,0,6e3)}function N(e,t,n,r,i,a){e.save(),e.fillStyle=`#1f2937`,e.beginPath(),e.arc(t,n,r,0,Math.PI*2),e.fill(),e.strokeStyle=`#94a3b8`,e.lineWidth=3,e.stroke(),e.strokeStyle=`#64748b`,e.lineWidth=4;for(let a=0;a<4;a++){let o=i+a*Math.PI/2;e.beginPath(),e.moveTo(t,n),e.lineTo(t+Math.cos(o)*(r-4),n+Math.sin(o)*(r-4)),e.stroke()}e.fillStyle=`#f5a623`,e.beginPath(),e.arc(t,n,5,0,Math.PI*2),e.fill(),e.fillStyle=`#e2e8f0`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(a,t,n+r+16),e.restore()}function ee(e,t,n,r,i){e.save();for(let a=0;a<i;a++){let i=t+a*44;e.strokeStyle=`rgba(226, 232, 240, 0.5)`,e.lineWidth=2,e.beginPath(),e.arc(i,n,18,0,Math.PI*2),e.stroke(),a<r&&A(e,i,n,15)}e.fillStyle=`#e2e8f0`,e.font=`12px sans-serif`,e.textAlign=`center`,e.fillText(`儲存槽 `+r+` / `+i,t+(i-1)*44/2,n-28),e.restore()}var P=2.2,F=.65,I={lessonId:`ir-3`,goal:`開向場上的球並用 intake 吸入 1 顆（hasBallSensor 變 true），限時 15 秒。intake 沒開就撞球，球會被推走；把球推出練習區（超過 5.5m）直接失敗。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；球距 SmartDashboard.getNumber("BallDistance", 0)（車頭前方幾公尺，起始 2.2）`,`hasBallSensor.get()（DigitalInput 通道 1）是否已吸到球；intakeMotor.set(power) > 0.3 視為開啟吸入`,`drive.arcadeDrive(xSpeed, 0, false) 前進（1 約穩態 3 m/s，有慣性）；右馬達須 setInverted(true)`,`吸入條件：intake 開啟且球在前方 0.65m 內；intake 沒開就撞上球，球會被車頭推著走，推出 5.5m 失敗`,`驗收：成功吸入 1 顆球（hasBallSensor 變 true）`],sensorNames:[`ballDistance`,`hasBall`],outputFields:[`intakePower`,`drivePower`],starter:`// 任務：開向球並用 intake 吸入 1 顆
double intakePower = 0;
double drivePower = 0;

double calculate(double ballDistance, double hasBall) {
  // TODO 1：drivePower 依 ballDistance 決定（越接近球越慢，避免撞飛或推走球）
  // TODO 2：intakePower 要在接近球之前就開啟（> 0.3 才吸得進去）
  // TODO 3：兩個輸出都夾在 -1～1 後寫入欄位
  return 0;
}`,hint:`intake 全程開著（例如 0.8）最保險；arcadeDrive 的 xSpeed 用 BallDistance × 0.55 左右（夾 -0.4~0.65），接近球自動減速。只開車不開 intake 會把球一路推到出界。`,timeoutSec:15,create(){let n=0,i=0,o=P,u=0,f=0,p=!1,m=Math.round(I.timeoutSec/e),h=()=>`球距 `+(o-n).toFixed(2)+` m　intake `+(p?`開啟`:`關閉`)+`　hasBall `+u+`　時間 `+(f*e).toFixed(1)+` / `+I.timeoutSec+` s`;return{sensors(){return{ballDistance:o-n,hasBall:u}},step(s){let c=r(s,`intakePower`,-1,1),l=r(s,`drivePower`,-1,1);p=c>.3;let d=1-Math.exp(-.02/a);i+=(l*3-i)*d,n+=i*e,f+=1;let h=o-n;if(!u){if(p&&h<=F&&h>=-.1){let e=n+.32;o+=t(e-o,-.027999999999999997,.027999999999999997),Math.abs(o-e)<=.1&&(u=1)}else h<.38&&h>-.5&&i>.02&&(o=n+.38)}let g={timeSec:f*e,ballDistance:o-n,hasBall:u};return u?{done:!0,passed:!0,message:`成功吸入 1 顆球，進球機構運作正確！`,metrics:g}:o>5.5||n>5.5||n<-1?{done:!0,passed:!1,message:`球被推出練習區——接近球前要先開啟 intake（> 0.3），不然只會把球推走。`,metrics:g}:f>=m?{done:!0,passed:!1,message:`15 秒到還沒吸到球（球距 `+(o-n).toFixed(2)+` m）——檢查 arcadeDrive 前進方向與 intake 是否開啟。`,metrics:g}:{done:!1,passed:!1,message:``,metrics:g}},draw(e,t,r){s(e,t,r);let i=d(t,r,-.6,5.8,-1.4,1.4);e.strokeStyle=`rgba(226, 232, 240, 0.5)`,e.lineWidth=2,e.beginPath(),e.moveTo(i.px(0),i.py(-1.1)),e.lineTo(i.px(0),i.py(1.1)),e.stroke(),l(e,i.px(n),i.py(0),0,46),e.fillStyle=p?`#f97316`:`#475569`,e.fillRect(i.px(n)+24,i.py(0)-16,7,32),e.fillStyle=`#e2e8f0`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`intake`,i.px(n)+28,i.py(0)-24),u?A(e,i.px(n),i.py(0),13):(A(e,i.px(o),i.py(0),15),e.fillStyle=`#fde68a`,e.font=`bold 12px sans-serif`,e.fillText(`球`,i.px(o),i.py(0)-24)),c(e,t,r,h())},statusText:h}}},L=5,te=20,ne=30,re=200,R={lessonId:`command-1`,goal:`球會陸續到進球口排隊：用 intake 吸入、indexer 把球推進儲存槽，存滿 5 顆後自動停下 intake 並維持 4 秒（限時 30 秒）。存滿還繼續吸入造成溢出直接失敗。`,apiDoc:[`IntakeSubsystem.periodic() 每 20ms 被呼叫一次；球陸續到進球口排隊`,`sensorA.get()（DigitalInput 0）輸送帶入口有球等待推進；incomingSensor.get()（DigitalInput 2）進球口有球排隊`,`SmartDashboard.getNumber("BallsStored", 0) 已存球數（0~5）；intakeMotor/indexerMotor.set(power) > 0.3 視為開啟`,`流程：intake 開約 0.4 秒球進 sensorA 位置；indexer 開約 0.6 秒球進儲存槽`,`驗收：存滿 5 顆後停下 intake 維持 4 秒未溢出（存滿再吸入直接失敗）`],sensorNames:[`sensorA`,`ballsStored`,`incoming`],outputFields:[`indexerPower`,`intakePower`],starter:`// 任務：吸球、輸送、計數，存滿 5 顆自動停 intake
double indexerPower = 0;
double intakePower = 0;

double calculate(double sensorA, double ballsStored, double incoming) {
  // TODO 1：sensorA 有球時，indexer 要開啟把球推進儲存槽
  // TODO 2：未存滿（ballsStored < 5）時 intake 開啟吸球
  // TODO 3：存滿 5 顆後 intake 必須停下，否則下一顆進來就溢出
  return 0;
}`,hint:`兩個獨立判斷就夠：indexer 在 sensorA.get() 為 true 時給 0.8、否則 0；intake 在 BallsStored < 5 時給 0.8、存滿給 0。intake 一直開著不停，存滿後下一顆球進來就溢出失敗。`,timeoutSec:30,create(){let t=0,n=!1,i=0,a=0,o=50,l=0,u=0,d=0,f=0,p=!1,m=!1,h=Math.round(R.timeoutSec/e),g=()=>`已存 `+t+` / 5　sensorA `+ +!!n+`　排隊 `+i+`　時間 `+(f*e).toFixed(1)+` / `+R.timeoutSec+` s`;return{sensors(){return{sensorA:+!!n,ballsStored:t,incoming:+(i>0)}},step(s){let c=r(s,`indexerPower`,-1,1),g=r(s,`intakePower`,-1,1);m=c>.3,p=g>.3,f+=1,f>=o&&a<8&&(i+=1,a+=1,o+=150),n&&m&&(u+=1,u>=ne&&(n=!1,t+=1,u=0));let _=!1;i>0&&!n&&p&&(l+=1,l>=te&&(--i,n=!0,l=0,t>=L&&(_=!0))),t>=L&&(d=p?0:d+1);let v={timeSec:f*e,ballsStored:t,overflow:+!!_};return _?{done:!0,passed:!1,message:`溢出！已存滿 5 顆還繼續吸入——BallsStored 到 5 就要停下 intake。`,metrics:v}:t>=L&&d>=re?{done:!0,passed:!0,message:`存滿 5 顆並正確停下 intake，輸送計數成功！`,metrics:v}:f>=h?{done:!0,passed:!1,message:`30 秒到，只存了 `+t+` / 5 顆——檢查 intake/indexer 是否依 sensorA 與 BallsStored 控制。`,metrics:v}:{done:!1,passed:!1,message:``,metrics:v}},draw(e,r,a){s(e,r,a);let o=(a-26)/2;e.fillStyle=`#1f2937`,e.strokeStyle=`#2563eb`,e.lineWidth=3,e.fillRect(r*.3,o-62,r*.58,124),e.strokeRect(r*.3,o-62,r*.58,124),ee(e,r*.52,o+18,t,L);let l=r*.38;e.strokeStyle=n?`#ef4444`:`rgba(226, 232, 240, 0.4)`,e.lineWidth=2,e.setLineDash([4,4]),e.beginPath(),e.moveTo(l,o-56),e.lineTo(l,o+56),e.stroke(),e.setLineDash([]),n&&A(e,l,o+18,15),e.fillStyle=`#e2e8f0`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`sensorA `+ +!!n,l,o-40),e.fillStyle=p?`#f97316`:`#475569`,e.fillRect(r*.3-10,o-8,8,52),e.fillStyle=`#e2e8f0`,e.fillText(`intake`,r*.3-6,o-16);for(let t=0;t<Math.min(i,3);t++)A(e,r*.3-42-t*40,o+18,15);i>0&&e.fillText(`排隊 `+i,r*.3-42,o-16),e.fillStyle=m?`#22c55e`:`#475569`,e.font=`bold 12px sans-serif`,e.fillText(`indexer `+(m?`推進中`:`停止`),r*.59,o-40),c(e,r,a,g())},statusText:g}}},ie=5,ae=20,oe=40,se=100,z={lessonId:`command-2`,goal:`連續進 5 顆球不卡球：intake 把球吸到定位後，及時用 indexer 送進儲存槽（限時 40 秒）。球停在 intake 超過 2 秒且 indexer 沒動，就算卡球失敗。`,apiDoc:[`IntakeSubsystem.periodic() 每 20ms 被呼叫一次；連續進 5 顆球不卡球`,`hasBallAtIntakeSensor.get()（DigitalInput 1）球已吸到 intake 定位等待輸送；sensorA.get()（DigitalInput 0）儲存槽入口光電門（球被 indexer 送入時短暫為 true）`,`SmartDashboard.getNumber("BallsStored", 0) 已存球數；intakeMotor/indexerMotor.set(power) > 0.3 視為開啟`,`流程：intake 開約 0.4 秒球到定位；indexer 開約 0.8 秒球通過 sensorA 進儲存槽`,`卡球判定：球在 intake 定位停超過 2 秒且 indexer 未開啟，球卡死失敗；驗收存滿 5 顆`],sensorNames:[`hasBallAtIntake`,`ballsStored`,`sensorA`],outputFields:[`intakePower`,`indexerPower`],starter:`// 任務：協調 intake 與 indexer，連續進 5 顆不卡球
double intakePower = 0;
double indexerPower = 0;

double calculate(double hasBallAtIntake, double ballsStored, double sensorA) {
  // TODO 1：hasBallAtIntake == 1 時，哪個機構要動、哪個要停？
  // TODO 2：intake 沒球且未存滿時，開 intake 吸下一顆
  // TODO 3：注意卡球判定——球在 intake 停超過 2 秒且 indexer 沒動就失敗
  return 0;
}`,hint:`狀態機兩態就夠：hasBallAtIntakeSensor 為 true 時 intake 停、indexer 開（把球送走）；否則 indexer 停、intake 開（存滿就停）。等 sensorA 亮才開 indexer 會永遠等不到——球還沒被送過去，sensorA 不會亮，2 秒後卡球。`,timeoutSec:40,create(){let t=0,n=!1,i=0,a=0,o=25,l=0,u=0,d=0,f=0,p=0,m=0,h=0,g=!1,_=!1,v=Math.round(z.timeoutSec/e),y=()=>n&&u>=10&&u<oe?1:0,b=()=>`已存 `+t+` / 5　intake `+(n?`有球`:`空`)+`　sensorA `+y()+`　卡球計時 `+(d*e).toFixed(1)+` s　時間 `+(h*e).toFixed(1)+` / `+z.timeoutSec+` s`;return{sensors(){return{hasBallAtIntake:+!!n,ballsStored:t,sensorA:y()}},step(s){let c=r(s,`intakePower`,-1,1),b=r(s,`indexerPower`,-1,1);g=c>.3,_=b>.3,h+=1,h>=o&&a<8&&(i+=1,a+=1,o+=100),i>0&&!n&&g&&(l+=1,l>=ae&&(--i,n=!0,l=0,u=0,d=0)),n&&_?(u+=1,d=0,u>=oe&&(n=!1,t+=1,u=0)):n&&(d+=1,d>f&&(f=d));let x=y();x===1&&m===0&&(p+=1),m=x;let S={timeSec:h*e,ballsStored:t,sensorEdges:p,maxJamSec:f*e};return t>=ie?{done:!0,passed:!0,message:`連續進 5 顆不卡球，機構協調狀態機正確！`,metrics:S}:d>se?{done:!0,passed:!1,message:`卡球！球在 intake 停超過 2 秒且 indexer 沒動——有球時要及時開 indexer 把球送走。`,metrics:S}:h>=v?{done:!0,passed:!1,message:`40 秒到，只存了 `+t+` / 5 顆——檢查 intake/indexer 的協調邏輯。`,metrics:S}:{done:!1,passed:!1,message:``,metrics:S}},draw(e,r,a){s(e,r,a);let o=(a-26)/2;e.fillStyle=`#1f2937`,e.strokeStyle=`#2563eb`,e.lineWidth=3,e.fillRect(r*.3,o-62,r*.58,124),e.strokeRect(r*.3,o-62,r*.58,124),ee(e,r*.56,o+18,t,ie);let l=r*.38;e.fillStyle=g?`#f97316`:`#475569`,e.fillRect(r*.3-10,o-8,8,52),e.fillStyle=`#e2e8f0`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`intake`,r*.3-6,o-16),n&&A(e,l+u/oe*r*.14,o+18,15),e.fillStyle=`#e2e8f0`,e.fillText(`定位 `+ +!!n,l,o-40);let f=r*.47;e.strokeStyle=y()?`#ef4444`:`rgba(226, 232, 240, 0.4)`,e.lineWidth=2,e.setLineDash([4,4]),e.beginPath(),e.moveTo(f,o-56),e.lineTo(f,o+56),e.stroke(),e.setLineDash([]),e.fillStyle=`#e2e8f0`,e.fillText(`sensorA `+y(),f,o-40);for(let t=0;t<Math.min(i,3);t++)A(e,r*.3-42-t*40,o+18,15);if(i>0&&e.fillText(`排隊 `+i,r*.3-42,o-16),e.fillStyle=_?`#22c55e`:`#475569`,e.font=`bold 12px sans-serif`,e.fillText(`indexer `+(_?`推進中`:`停止`),r*.72,o-40),n&&d>0){let t=Math.min(1,d/se);e.fillStyle=`rgba(226, 232, 240, 0.25)`,e.fillRect(r*.38,o+48,r*.4,8),e.fillStyle=t>.7?`#ef4444`:`#f59e0b`,e.fillRect(r*.38,o+48,r*.4*t,8),e.fillStyle=`#fca5a5`,e.font=`11px sans-serif`,e.fillText(`卡球計時`,r*.58,o+44)}c(e,r,a,b())},statusText:b}}},ce=50,le=50,B={lessonId:`ir-1`,goal:`把飛輪轉速控制到 3500 RPM，停在 ±50 RPM 內並穩定 1 秒（限時 15 秒）。`,apiDoc:[`ShooterSubsystem.periodic() 每 20ms 被呼叫一次；目標 SmartDashboard.getNumber("TargetRpm", 3500)`,`flywheelMotor.getEncoder().getVelocity() 目前 RPM；flywheelMotor.setVoltage(v) 給電壓（0~12）`,`飛輪物理：NEO 直驅約 473 RPM/V，穩態轉速約 voltage * 473 - 90（負載損失約 90 RPM），加速有慣性（時間常數約 0.35 秒）`,`前饋約 targetRpm / 473，純前饋會停在目標下方約 90 RPM，必須加回授（P/I 或 PIDController）修正`,`驗收：|targetRpm - 目前轉速| ≤ 50 持續 1 秒`],sensorNames:[`targetRpm`,`currentRpm`],outputFields:[`voltage`],starter:`// 任務：飛輪 PID + 前饋，3500 RPM 穩定在 ±50 內
double integral = 0;
double voltage = 0;

double calculate(double targetRpm, double currentRpm) {
  double error = targetRpm - currentRpm;
  // TODO 1：前饋項——維持轉速約需 targetRpm / 473 伏特
  // TODO 2：回授項——error 乘上小係數修正負載落差（可再加 integral 項）
  // TODO 3：voltage 夾在 0～12 後寫入欄位
  return 0;
}`,hint:`voltage = targetRpm / 473 + error × 0.004 左右（夾 0~12），error = targetRpm - flywheelMotor.getEncoder().getVelocity()。只給前饋會停在約 3410 RPM（負載損失），過不了 ±50；P 係數太大（如 0.02）會震盪。`,timeoutSec:15,create(){let n=0,i=0,a=0,o=0,l=Math.round(B.timeoutSec/e),u=()=>`轉速 `+Math.round(n)+` / 3500 RPM　誤差 `+Math.round(j-n)+`　穩定 `+(a*e).toFixed(1)+` / 1.0 s　時間 `+(o*e).toFixed(1)+` / `+B.timeoutSec+` s`;return{sensors(){return{targetRpm:j,currentRpm:n}},step(t){let s=r(t,`voltage`,0,12);n=M(n,s),i+=n/60*Math.PI*2*e*.05,o+=1;let c=j-n;a=Math.abs(c)<=ce?a+1:0;let u={timeSec:o*e,error:c,rpm:n};return a>=le?{done:!0,passed:!0,message:`飛輪穩定在 `+Math.round(n)+` RPM（誤差 `+Math.abs(Math.round(c))+`），前饋 + 回授正確！`,metrics:u}:o>=l?{done:!0,passed:!1,message:`15 秒到，轉速 `+Math.round(n)+` RPM（誤差 `+Math.round(c)+`）——純前饋會因負載停在目標下方約 90 RPM，要加回授修正。`,metrics:u}:{done:!1,passed:!1,message:``,metrics:u}},draw(e,r,a){s(e,r,a);let o=(a-26)/2;N(e,r*.3,o-8,Math.min(64,a*.26),i,`飛輪 `+Math.round(n)+` RPM`);let l=r*.52,d=r*.4,f=o-8,p=e=>l+t(e,0,4500)/4500*d;e.fillStyle=`rgba(226, 232, 240, 0.15)`,e.fillRect(l,f-12,d,24),e.fillStyle=`rgba(34, 197, 94, 0.45)`,e.fillRect(p(3450),f-12,p(3550)-p(3450),24),e.fillStyle=Math.abs(3500-n)<=ce?`#22c55e`:`#f5a623`,e.fillRect(l,f-12,Math.max(0,p(n)-l),24),e.strokeStyle=`#f97316`,e.lineWidth=3,e.beginPath(),e.moveTo(p(j),f-20),e.lineTo(p(j),f+20),e.stroke(),e.fillStyle=`#e2e8f0`,e.font=`12px sans-serif`,e.textAlign=`center`,e.fillText(`目標 3500 ±50`,p(j),f-28),e.fillText(Math.round(n)+` RPM`,l+d/2,f+36),c(e,r,a,u())},statusText:u}}},ue=3,de=100,fe=450,pe=25,V={lessonId:`command-3`,goal:`射球序列：飛輪到速（3500 RPM 附近）才送球，3 球全進（限時 25 秒）。射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪會掉速約 450 RPM，要等重新到速。`,apiDoc:[`ShooterSubsystem.periodic() 每 20ms 被呼叫一次；目標 SmartDashboard.getNumber("TargetRpm", 3500)，剩球 SmartDashboard.getNumber("BallsRemaining", 0)`,`flywheelMotor.setVoltage(v) 控制飛輪（物理同課 14）；indexerMotor.set(power) > 0.3 視為 feed 送球（保持開啟會每 0.5 秒連續送一球）`,`射出瞬間轉速誤差超過 ±100 RPM 就打偏；每射一球飛輪掉速約 450 RPM，要等重新到速再 feed`,`驗收：3 球全部命中（球用完未全進失敗）`],sensorNames:[`targetRpm`,`currentRpm`,`ballsRemaining`],outputFields:[`voltage`,`feed`],starter:`// 任務：到速才 feed，3 球全進
double voltage = 0;
double feed = 0;

double calculate(double targetRpm, double currentRpm, double ballsRemaining) {
  double error = targetRpm - currentRpm;
  // TODO 1：voltage 用課 14 的前饋 + 回授控制飛輪到 targetRpm
  // TODO 2：feed 只在 |error| 夠小（到速）時給 1，否則 0 等轉速回復
  // TODO 3：射完一球轉速會掉約 450 RPM，不要連續 feed
  return 0;
}`,hint:`voltage 沿用課 14（targetRpm / 473 + error × 0.004）；indexer 只在 Math.abs(error) <= 50 時開，比命中範圍 ±100 更嚴留邊際。indexer 一直開著會在飛輪還沒到速時就把球送出去打偏。`,timeoutSec:25,create(){let t=0,n=0,i=ue,a=0,o=0,l=0,u=0,d=-1,f=!1,p=0,m=Math.round(V.timeoutSec/e),h=()=>`轉速 `+Math.round(t)+` / 3500 RPM　誤差 `+Math.round(j-t)+`　命中 `+a+` / 3　剩球 `+i+`　時間 `+(p*e).toFixed(1)+` / `+V.timeoutSec+` s`;return{sensors(){return{targetRpm:j,currentRpm:t,ballsRemaining:i}},step(s){let c=r(s,`voltage`,0,12),h=r(s,`feed`,0,1);t=M(t,c),n+=t/60*Math.PI*2*e*.05,p+=1,l>0&&--l,d>=0&&(d+=1);let g=!1;if(h>.5&&i>0&&l<=0){let e=j-t;u=e,f=Math.abs(e)<=de,f&&(a+=1),o+=1,--i,t=Math.max(0,t-fe),l=pe,d=0,g=!0}let _={timeSec:p*e,hits:a,shots:o,ballsRemaining:i,lastShotError:u,rpm:t};return a>=ue?{done:!0,passed:!0,message:`3 球全進！到速才 feed、掉速後等回復，射球序列正確。`,metrics:_}:g&&i<=0?{done:!0,passed:!1,message:`球用完了，只進 `+a+` / 3 球（最後一球射出誤差 `+Math.round(u)+` RPM）——要等 |誤差| ≤ 100 才 feed。`,metrics:_}:p>=m?{done:!0,passed:!1,message:`25 秒到，命中 `+a+` / 3 球——檢查飛輪控制與 feed 時機。`,metrics:_}:{done:!1,passed:!1,message:``,metrics:_}},draw(e,r,o){s(e,r,o);let l=(o-26)/2,u=r*.24,p=l+6;e.fillStyle=`#1f2937`,e.strokeStyle=`#2563eb`,e.lineWidth=3,e.fillRect(r*.08,l-6,r*.3,62),e.strokeRect(r*.08,l-6,r*.3,62),N(e,u,p-34,Math.min(42,o*.17),n,Math.round(t)+` RPM`);for(let t=0;t<i;t++)A(e,r*.13+t*36,l+26,13);let m=Math.abs(j-t)<=de;e.fillStyle=m?`#22c55e`:`#f59e0b`,e.font=`bold 13px sans-serif`,e.textAlign=`center`,e.fillText(m?`到速 READY`:`加速中…`,u,l-84);let g=r*.86,_=l-44,v=Math.min(40,o*.16);e.strokeStyle=`#f97316`,e.lineWidth=4,e.beginPath();for(let t=0;t<6;t++){let n=t*Math.PI/3+Math.PI/6,r=g+Math.cos(n)*v,i=_+Math.sin(n)*v;t===0?e.moveTo(r,i):e.lineTo(r,i)}if(e.closePath(),e.stroke(),e.fillStyle=`#fdba74`,e.font=`bold 12px sans-serif`,e.fillText(`Power Port`,g,_-v-8),e.fillStyle=`#e2e8f0`,e.fillText(`命中 `+a+` / 3`,g,_+v+20),d>=0&&d<=30){let t=d/30,n=f?g:g-70,r=f?_:_+66;A(e,u+(n-u)*t,p-60+(r-(p-60))*t-Math.sin(t*Math.PI)*46,12)}c(e,r,o,h())},statusText:h}}};function H(n,r){let i=1-Math.exp(-.02/.2);n.omega+=(r*90-n.omega)*i,n.tx=t(n.tx-n.omega*e,-29.8,29.8)}function U(e,t,n,r,i){e.save(),e.strokeStyle=`#f97316`,e.lineWidth=4,e.beginPath();for(let i=0;i<6;i++){let a=i*Math.PI/3+Math.PI/6,o=t+Math.cos(a)*r,s=n+Math.sin(a)*r;i===0?e.moveTo(o,s):e.lineTo(o,s)}e.closePath(),e.stroke(),e.fillStyle=`#fdba74`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(i,t,n-r-8),e.restore()}function W(e,t,n,r,i,a,o){if(t<0||t>30)return;let s=t/30,c=n?a:a-64,l=n?o:o+62;A(e,r+(c-r)*s,i+(l-i)*s-Math.sin(s*Math.PI)*42,12)}function me(e,t,n,r,i){e.save(),e.fillStyle=i?`#f59e0b`:`#334155`,e.beginPath(),e.arc(t,n,17,0,Math.PI*2),e.fill(),e.strokeStyle=i?`#fde68a`:`rgba(226, 232, 240, 0.5)`,e.lineWidth=2,e.stroke(),e.fillStyle=i?`#451a03`:`#cbd5e1`,e.font=`bold 11px sans-serif`,e.textAlign=`center`,e.fillText(r,t,n+4),e.restore()}function he(e,t){e.save(),e.fillStyle=`rgba(2, 6, 23, 0.75)`,e.fillRect(10,10,Math.max(170,t.length*15),26),e.fillStyle=`#fde68a`,e.font=`bold 13px sans-serif`,e.textAlign=`left`,e.fillText(t,18,28),e.restore()}var ge=2,_e=14,ve=6.2,G=1,K=100,q=450,ye=25,J={lessonId:`sensors-4`,goal:`用 Limelight 瞄準射球：把 tx 對準到 |tx| < 1 度、飛輪到速 3500 RPM 後才 feed，2 球全進（限時 25 秒）。沒對準或沒到速就射會打偏，球用完未全進就失敗。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；Limelight 經 NetworkTableInstance.getDefault().getTable("limelight") 讀取`,`getEntry("tx").getDouble(0) 水平偏移角（正值目標在右邊，起始 +14）；getEntry("ty") 垂直角（本課固定 6.2）、getEntry("tv") 是否看到目標`,`真 WPILib 慣例：drive.arcadeDrive(0, zRotation, false) 的 zRotation 正值逆時針（向左），tx 正值要向右轉，所以 zRotation 給負值；1 約 90 度/秒，有慣性`,`flywheelMotor.setVoltage(v) 控制到 SmartDashboard TargetRpm（3500）；indexerMotor > 0.3 為 feed，每射一球掉速約 450 RPM`,`命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；驗收 2 球全進`],sensorNames:[`tx`,`ty`,`currentRpm`],outputFields:[`turn`,`voltage`,`feed`],starter:`// 任務：Limelight 瞄準（|tx| < 1 度）+ 飛輪到速才 feed，2 球全進
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double tx, double ty, double currentRpm) {
  // TODO 1：turn 依 tx 比例計算（tx 正值目標在右邊，要向右轉），夾在 -1～1
  // TODO 2：voltage 用課 14 的前饋 + 回授把飛輪控制到 3500 RPM
  // TODO 3：feed 只在 |tx| 夠小且轉速誤差夠小時給 1，否則 0
  return 0;
}`,hint:`zRotation = -tx × 0.04 左右（夾 ±0.6），tx 正值（目標在右邊）要向右轉、z 給負值；voltage 沿用課 14；indexer 同時檢查 Math.abs(tx) < 0.7 與轉速誤差 ≤ 50。z 符號寫反 tx 會越轉越大，永遠對不準。`,timeoutSec:25,create(){let t={tx:_e,omega:0},n=0,i=ge,a=0,o=0,u=0,d=-1,f=!1,p=0,m=0,h=Math.round(J.timeoutSec/e),g=()=>`tx `+t.tx.toFixed(1)+` 度　ty 6.2　轉速 `+Math.round(n)+` / 3500 RPM　命中 `+a+` / 2　剩球 `+i+`　時間 `+(m*e).toFixed(1)+` / `+J.timeoutSec+` s`;return{sensors(){return{tx:t.tx,ty:ve,currentRpm:n}},step(s){let c=r(s,`turn`,-1,1),l=r(s,`voltage`,0,12),g=r(s,`feed`,0,1);H(t,c),n=M(n,l),m+=1,u>0&&--u,d>=0&&(d+=1);let _=!1;g>.5&&i>0&&u<=0&&(p=t.tx,f=Math.abs(t.tx)<G&&Math.abs(3500-n)<=K,f&&(a+=1),o+=1,--i,n=Math.max(0,n-q),u=ye,d=0,_=!0);let v={timeSec:m*e,hits:a,shots:o,ballsRemaining:i,tx:t.tx,lastShotTx:p,rpm:n};return a>=ge?{done:!0,passed:!0,message:`2 球全進！Limelight 瞄準與到速 feed 都正確。`,metrics:v}:_&&i<=0?{done:!0,passed:!1,message:`球用完了，只進 `+a+` / 2 球（最後一球射出時 tx = `+p.toFixed(1)+` 度）——要等 |tx| < 1 度且飛輪到速才 feed。`,metrics:v}:m>=h?{done:!0,passed:!1,message:`25 秒到，命中 `+a+` / 2 球，tx = `+t.tx.toFixed(1)+` 度——檢查 zRotation 符號（tx 正值要向右轉，給負值）與 feed 條件。`,metrics:v}:{done:!1,passed:!1,message:``,metrics:v}},draw(e,r,o){s(e,r,o);let u=(o-26)/2,p=r*.2,m=u+14,h=r*.86,_=u-34,v=-t.tx*Math.PI/180;e.strokeStyle=Math.abs(t.tx)<G?`#22c55e`:`rgba(245, 166, 35, 0.6)`,e.lineWidth=2,e.setLineDash([6,5]),e.beginPath(),e.moveTo(p,m),e.lineTo(p+Math.cos(v)*r*.62,m+Math.sin(v)*r*.62),e.stroke(),e.setLineDash([]),U(e,h,_,Math.min(38,o*.15),`Power Port`),l(e,p,m,v,48);for(let t=0;t<i;t++)A(e,p-12+t*30,m+42,12);let y=Math.abs(t.tx)<G,b=Math.abs(j-n)<=K;e.fillStyle=y?`#22c55e`:`#f59e0b`,e.font=`bold 13px sans-serif`,e.textAlign=`center`,e.fillText(y?`已對準 |tx| < 1°`:`瞄準中 tx = `+t.tx.toFixed(1)+`°`,r*.52,30),e.fillStyle=b?`#22c55e`:`#f59e0b`,e.fillText(b?`飛輪到速`:`飛輪加速中 `+Math.round(n)+` RPM`,r*.52,50),e.fillStyle=`#e2e8f0`,e.font=`12px sans-serif`,e.fillText(`命中 `+a+` / 2`,h,_+Math.min(38,o*.15)+20),W(e,d,f,p+24,m-10,h,_),c(e,r,o,g())},statusText:g}}},be=2200,Y=[2,3.5,5],xe=[10,-12,8],Se=100,Ce=450,we=25,X={lessonId:`ir-2`,goal:`三個射球距離依序出現（2.0、3.5、5.0 公尺），依距離算出目標轉速、瞄準對齊後各射 1 球，3 球全進（限時 40 秒）。每個距離只有 1 球，打偏直接失敗。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；目前距離 SmartDashboard.getNumber("DistanceM", 0)，三個距離依序 2.0、3.5、5.0 公尺`,`目標轉速公式 targetRpm = 2200 + 400 * distanceM（2.0m→3000、3.5m→3600、5.0m→4200 RPM）；射進一球後距離與 tx 重置到下一段，每 tick 重算`,`Limelight tx 正值目標在右邊；arcadeDrive zRotation 正值向左，瞄準符號想清楚（z 約 -tx * 0.04）`,`flywheelMotor.setVoltage(v) 前饋 + 回授控制到 targetRpm；indexerMotor > 0.3 為 feed，每射一球掉速約 450 RPM`,`命中：射出瞬間 |tx| < 1 度且轉速誤差 ≤ 100 RPM；每距離只有 1 球，打偏直接失敗；驗收 3 球全進`],sensorNames:[`distanceM`,`currentRpm`,`tx`],outputFields:[`turn`,`voltage`,`feed`],starter:`// 任務：依距離算目標轉速，三個距離各射 1 球全進
double turn = 0;
double voltage = 0;
double feed = 0;

double calculate(double distanceM, double currentRpm, double tx) {
  // TODO 1：用 apiDoc 的公式由 distanceM 算出這個距離的 targetRpm
  // TODO 2：turn 依 tx 比例瞄準；voltage 用前饋 + 回授控制到 targetRpm
  // TODO 3：feed 只在 |tx| 夠小且轉速接近 targetRpm 時給 1
  return 0;
}`,hint:`targetRpm = 2200 + 400 × DistanceM，每 tick 重算（距離會變）；zRotation = -tx × 0.04；voltage = targetRpm / 473 + (targetRpm - 目前轉速) × 0.004；indexer 同時檢查 |tx| < 0.7 與轉速誤差 ≤ 50。固定用 3500 RPM 射全部距離，第一球（目標 3000）就會偏掉。`,timeoutSec:40,create(){let t=0,n={tx:xe[0],omega:0},i=0,a=0,o=0,u=0,d=-1,f=!1,p=0,m=0,h=Math.round(X.timeoutSec/e),g=()=>Y[Math.min(t,Y.length-1)],_=()=>be+400*g(),v=()=>`距離 `+(t+1)+` / 3：`+g().toFixed(1)+` m　目標 `+_()+` RPM　目前 `+Math.round(i)+` RPM　tx `+n.tx.toFixed(1)+` 度　命中 `+a+` / 3　時間 `+(m*e).toFixed(1)+` / `+X.timeoutSec+` s`;return{sensors(){return{distanceM:g(),currentRpm:i,tx:n.tx}},step(s){let c=r(s,`turn`,-1,1),l=r(s,`voltage`,0,12),v=r(s,`feed`,0,1);if(H(n,c),i=M(i,l),m+=1,u>0&&--u,d>=0&&(d+=1),v>.5&&t<Y.length&&u<=0){let r=_();p=r-i,f=Math.abs(n.tx)<G&&Math.abs(p)<=Se,o+=1,i=Math.max(0,i-Ce),u=we,d=0;let s={timeSec:m*e,hits:a+ +!!f,shots:o,distanceM:g(),targetRpm:r,lastShotError:p,tx:n.tx,rpm:i};if(!f)return{done:!0,passed:!1,message:g().toFixed(1)+` 公尺這一球打偏（目標 `+r+` RPM、射出誤差 `+Math.round(p)+` RPM、tx `+n.tx.toFixed(1)+` 度）——每個距離只有 1 球，要依距離算轉速並對準才射。`,metrics:s};if(a+=1,t+=1,t>=Y.length)return{done:!0,passed:!0,message:`三個距離全部命中！依距離計算轉速與瞄準都正確。`,metrics:s};n.tx=xe[t],n.omega=0}let y={timeSec:m*e,hits:a,shots:o,distanceM:g(),targetRpm:_(),lastShotError:p,tx:n.tx,rpm:i};return m>=h?{done:!0,passed:!1,message:`40 秒到，命中 `+a+` / 3 球（目前距離 `+g().toFixed(1)+` m、目標 `+_()+` RPM、目前 `+Math.round(i)+` RPM、tx `+n.tx.toFixed(1)+` 度）。`,metrics:y}:{done:!1,passed:!1,message:``,metrics:y}},draw(e,r,o){s(e,r,o);let u=(o-26)/2,p=r*.16,m=u+16,h=r*.88,y=u-36,b=-n.tx*Math.PI/180;e.strokeStyle=`rgba(148, 163, 184, 0.6)`,e.lineWidth=1,e.setLineDash([4,4]),e.beginPath(),e.moveTo(p,m+34),e.lineTo(h,m+34),e.stroke(),e.setLineDash([]),e.fillStyle=`#e2e8f0`,e.font=`bold 12px sans-serif`,e.textAlign=`center`,e.fillText(g().toFixed(1)+` m → 目標 `+_()+` RPM`,(p+h)/2,m+52),e.strokeStyle=Math.abs(n.tx)<G?`#22c55e`:`rgba(245, 166, 35, 0.6)`,e.lineWidth=2,e.setLineDash([6,5]),e.beginPath(),e.moveTo(p,m),e.lineTo(p+Math.cos(b)*r*.66,m+Math.sin(b)*r*.66),e.stroke(),e.setLineDash([]),U(e,h,y,Math.min(38,o*.15),`Power Port`),l(e,p,m,b,48),A(e,p,m+42,12);for(let n=0;n<Y.length;n++){let i=r*.42+n*92;e.fillStyle=n<a?`#22c55e`:n===t?`#f59e0b`:`#334155`,e.beginPath(),e.arc(i,28,13,0,Math.PI*2),e.fill(),e.fillStyle=`#0f172a`,e.font=`bold 10px sans-serif`,e.fillText(Y[n].toFixed(1)+`m`,i,32)}e.fillStyle=`#e2e8f0`,e.font=`12px sans-serif`,e.fillText(`目前 `+Math.round(i)+` RPM　tx `+n.tx.toFixed(1)+`°`,r*.52,56),W(e,d,f,p+24,m-10,h,y),c(e,r,o,v())},statusText:v}}},Te={x:2.5,y:0},Z={x:4.3,y:1.3},Ee=.35,De=.65,Oe=25,ke=19,Ae={lessonId:`wpilib-1`,goal:`15 秒自動模式：開出起始區（+5 分）→ 射進 3 球（每球 +4 分，自動外圈）→ 開到球堆撿 2 球（每球 +2 分，練習計分——正式比賽撿球本身不計分，本課用來獎勵完成撿球），總分達標 19 / 21 分。waypointIndex 告訴你現在進行到哪一段。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；15 秒自動，階段由 SmartDashboard.getNumber("WaypointIndex", 0) 指示（模擬自動推進）`,`SmartDashboard：Distance 到目標點距離 m、HeadingError 夾角（正值目標在左邊/逆時針，與 arcadeDrive zRotation 同號）、BallsStored 車上球數、TargetRpm 飛輪目標 3500`,`階段：0 開向路徑點離開起始區（進 0.35m 內 +5）；1 原地射球（到速才開 indexer feed，> 0.3 送球，每進 +4）；2 開向球堆撿球（0.65m 內且 intake > 0.3，每 0.5 秒撿 1 球 +2 練習計分）；3 完成`,`drive.arcadeDrive(throttle, zRotation, false) 開車；flywheelMotor.setVoltage(v) 控制飛輪，可全程預轉省時間`,`計分：離開起始區 5 + 射進每球 4 + 撿到每球 2（練習計分），滿分 21，達標 19；15 秒到未完成失敗`],sensorNames:[`distance`,`headingError`,`waypointIndex`,`ballsStored`,`currentRpm`],outputFields:[`throttle`,`turn`,`intakePower`,`voltage`,`feed`],starter:`// 任務：15 秒自動——開出起始區、射 3 球、撿 2 球，得分達標 19
double throttle = 0;
double turn = 0;
double intakePower = 0;
double voltage = 0;
double feed = 0;

double calculate(double distance, double headingError, double waypointIndex,
                 double ballsStored, double currentRpm) {
  // TODO 1：waypointIndex == 0 或 2 時開車：throttle 依 distance、turn 依 headingError
  //         （夾角大時先放慢前進、先轉向）
  // TODO 2：waypointIndex == 1 時停車射球：voltage 控制飛輪到 3500，到速才 feed
  // TODO 3：waypointIndex == 2 時記得開 intake 撿球；飛輪可以提早預轉省時間
  return 0;
}`,hint:`依 WaypointIndex 分段：開車段 throttle = Distance × 0.45（夾 0~0.75）、zRotation = HeadingError × 0.02（夾 ±0.6），|HeadingError| > 25 度時 throttle 壓到 0.15 先轉向；射球段停車、voltage 沿用課 14、|誤差| ≤ 50 才開 indexer；撿球段開車同時 intake = 0.8。voltage 全程預轉飛輪，進射球段不用等加速。`,timeoutSec:15,create(){let a=i(0,0),f=0,p=3,m=0,h=0,g=0,_=0,v=0,y=0,b=0,x=-1,S=!1,C=0,w=Math.round(Ae.timeoutSec/e),T=()=>f===0?Te:f===2?Z:null,E=()=>{let e=T();if(!e)return{distance:0,headingError:0};let t=e.x-a.x,r=e.y-a.y;return{distance:Math.hypot(t,r),headingError:n((Math.atan2(r,t)-a.heading)*180/Math.PI)}},D=[`0 開出起始區`,`1 射 3 球`,`2 撿 2 球`,`3 完成`],O=()=>`自動 `+D[Math.min(f,3)]+`　得分 `+h+` / 21（達標 19）　球 `+p+`　轉速 `+Math.round(m)+` RPM　時間 `+(C*e).toFixed(1)+` / `+Ae.timeoutSec+` s`;return{sensors(){let e=E();return{distance:e.distance,headingError:e.headingError,waypointIndex:f,ballsStored:p,currentRpm:m}},step(n){let i=r(n,`throttle`,-1,1),s=r(n,`turn`,-1,1),c=r(n,`intakePower`,-1,1),l=r(n,`voltage`,0,12),u=r(n,`feed`,0,1);o(a,t(i+s,-1,1),t(i-s,-1,1),.99,1.01),m=M(m,l),C+=1,b>0&&--b,x>=0&&(x+=1),f===0&&E().distance<=Ee?(h+=5,f=1):f===1?u>.5&&p>0&&b<=0&&(S=Math.abs(j-m)<=K,S&&(g+=1,h+=4),_+=1,--p,m=Math.max(0,m-q),b=ye,x=0,p<=0&&(f=2)):f===2&&(E().distance<=De&&c>.3&&v<2?(y+=1,y>=Oe&&(y=0,v+=1,p+=1,h+=2,v>=2&&(f=3))):y=0);let d={timeSec:C*e,score:h,hits:g,shots:_,collected:v,ballsStored:p,waypointIndex:f,rpm:m};if(f>=3){let e=h>=ke;return{done:!0,passed:e,message:e?`自動流程完成，得分 `+h+` / 21，達標！`:`自動流程完成但得分 `+h+` / 21，未達標 19（射進 `+g+` / 3 球）——到速才 feed。`,metrics:d}}if(C>=w){let e=[];return f===0&&e.push(`未開出起始區（距路徑點還 `+E().distance.toFixed(2)+` m，要進 0.35 m 內）`),f<=1&&e.push(`射球未完成（射進 `+g+` / 3 球`+(f===1?`，車上還剩 `+p+` 球未射`:``)+`）`),f<=2&&e.push(`撿球未完成（撿到 `+v+` / 2 球`+(f===2?`，距球堆 `+E().distance.toFixed(2)+` m，要進 0.65 m 內且 intake 馬達 > 0.3`:``)+`）`),{done:!0,passed:!1,message:`15 秒自動時間到，停在階段 `+D[Math.min(f,3)]+`，得分 `+h+` / 21。未達成：`+e.join(`；`)+`。`,metrics:d}}return{done:!1,passed:!1,message:``,metrics:d}},draw(e,t,n){s(e,t,n);let r=d(t,n,-.6,5.8,-1.9,2.7);e.fillStyle=`rgba(37, 99, 235, 0.16)`,e.fillRect(r.px(-.6),r.py(-1.6),r.px(1)-r.px(-.6),r.py(1.6)-r.py(-1.6)),e.strokeStyle=`#60a5fa`,e.lineWidth=3,e.beginPath(),e.moveTo(r.px(1),r.py(-1.6)),e.lineTo(r.px(1),r.py(1.6)),e.stroke(),e.fillStyle=`#93c5fd`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`起始區`,r.px(.2),r.py(-1.75)),u(e,r.px(Te.x),r.py(Te.y),Ee*r.scale,`路徑點`,f>0);let i=2-v;for(let t=0;t<i;t++)A(e,r.px(Z.x)+(t-.5)*34,r.py(Z.y),14);e.fillStyle=`#fde68a`,e.font=`bold 12px sans-serif`,e.fillText(`球堆`,r.px(Z.x),r.py(Z.y)-24),U(e,r.px(5.35),r.py(-.7),Math.min(34,n*.13),`Power Port`),l(e,r.px(a.x),r.py(a.y),a.heading,44);for(let t=0;t<p;t++)A(e,r.px(a.x)-16+t*18,r.py(a.y)+34,9);he(e,`自動階段 `+D[Math.min(f,3)]),W(e,x,S,r.px(a.x)+20,r.py(a.y)-8,r.px(5.35),r.py(-.7)),c(e,t,n,O())},statusText:O}}},je=13,Me=50,Ne=25,Pe=50,Fe={lessonId:`git-2`,goal:`按鈕綁定一鍵序列：駕駛按一下 A 鈕（吸球），機器人自動吸球；再按一下 B 鈕（射球），自動瞄準（|tx| < 1 度）+ 飛輪到速後射進 1 球（限時 40 秒）。按鈕只按 0.5 秒，序列要自己 latch 住做完（或用 Trigger 綁定）。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；駕駛按一下 A 鈕（吸球）自動吸球，再按一下 B 鈕（射球）自動瞄準射進 1 球，按鈕只按 0.5 秒，序列要自己 latch`,`controller.getAButton() / getBButton()（XboxController），也可改用 CommandXboxController 的 Trigger 綁定（pad.a().onTrue(Commands.runOnce(...))）`,`hasBallSensor.get() 是否吸到球；Limelight tx 正值目標在右邊（起始 +13）；arcadeDrive zRotation 正值向左，瞄準 z 給負值`,`吸球：intake 與 indexer 同時開啟累計 1 秒吸到球（只開一個吸不到）；indexer 在射球時兼 feed——吸到球後要停下 indexer，等瞄準到速再開，否則立刻射偏`,`flywheelMotor.setVoltage(v) 控制到 3500 RPM；命中需 |tx| < 1 度且轉速誤差 ≤ 100 RPM，只有 1 球`],sensorNames:[`buttonIntake`,`buttonShoot`,`hasBall`,`currentRpm`,`tx`],outputFields:[`intakePower`,`indexerPower`,`voltage`,`feed`,`turn`],starter:`// 任務：一鍵吸球、一鍵瞄準射球（按鈕瞬間觸發，序列要 latch）
double state = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;
double turn = 0;

double calculate(double buttonIntake, double buttonShoot, double hasBall,
                 double currentRpm, double tx) {
  // TODO 1：buttonIntake 被按時把 state 切到吸球序列；吸球中 intake 與 indexer 都要開
  // TODO 2：hasBall == 1 後等 buttonShoot，再把 state 切到射球序列
  // TODO 3：射球序列 turn 瞄準 tx、voltage 控制飛輪，|tx| 小且到速才 feed
  return 0;
}`,hint:`state 狀態機：0 待命 →（A 鈕）1 吸球：intake = indexer = 0.8，hasBall 後進 2 等 B 鈕（期間 indexer 停下！）→（B 鈕）3 射球：zRotation = -tx × 0.04、voltage 沿用課 14、|tx| < 0.7 且誤差 ≤ 50 才開 indexer feed。按鈕邏輯寫反或沒 latch（只在按住時輸出）都完不成序列；也可用 CommandXboxController Trigger 綁定取代手刻 latch。`,timeoutSec:40,create(){let t={tx:je,omega:0},n=0,i=0,a=0,o=-1,u=0,d=0,f=-1,p=!1,m=0,h=Math.round(Fe.timeoutSec/e),g=()=>+(m>=Me&&m<75),_=()=>+(o>=0&&m>=o&&m<o+Ne),v=()=>`吸球鈕 `+g()+`　射球鈕 `+_()+`　hasBall `+i+`　tx `+t.tx.toFixed(1)+` 度　轉速 `+Math.round(n)+` RPM　時間 `+(m*e).toFixed(1)+` / `+Fe.timeoutSec+` s`;return{sensors(){return{buttonIntake:g(),buttonShoot:_(),hasBall:i,currentRpm:n,tx:t.tx}},step(s){let c=r(s,`intakePower`,-1,1),l=r(s,`indexerPower`,-1,1),g=r(s,`voltage`,0,12),_=r(s,`feed`,0,1),v=r(s,`turn`,-1,1);H(t,v),n=M(n,g),m+=1,f>=0&&(f+=1),!i&&c>.3&&l>.3&&(a+=1,a>=Pe&&(i=1,o=m+50));let y=!1;_>.5&&i&&(p=Math.abs(t.tx)<G&&Math.abs(3500-n)<=K,p&&(u+=1),d+=1,i=0,n=Math.max(0,n-q),f=0,y=!0);let b={timeSec:m*e,hits:u,shots:d,hasBall:i,buttonIntakePresses:1,buttonShootPresses:+(o>=0),tx:t.tx,rpm:n};return u>=1?{done:!0,passed:!0,message:`一鍵吸球 + 一鍵瞄準射球完成，按鈕綁定序列正確！`,metrics:b}:y?{done:!0,passed:!1,message:`射偏了（射出時 tx = `+t.tx.toFixed(1)+` 度、轉速 `+Math.round(n+q)+` RPM），只有 1 球——射球序列要等對準且到速才 feed。`,metrics:b}:m>=h?{done:!0,passed:!1,message:`40 秒到，序列未完成（hasBallSensor = `+i+`）——按鈕只按 0.5 秒，要用欄位 latch 住序列；吸球需 intake 與 indexer 同時開啟。`,metrics:b}:{done:!1,passed:!1,message:``,metrics:b}},draw(e,n,r){s(e,n,r);let a=(r-26)/2,o=n*.2,m=a+16,h=n*.86,y=a-34,b=-t.tx*Math.PI/180;e.strokeStyle=Math.abs(t.tx)<G?`#22c55e`:`rgba(245, 166, 35, 0.6)`,e.lineWidth=2,e.setLineDash([6,5]),e.beginPath(),e.moveTo(o,m),e.lineTo(o+Math.cos(b)*n*.6,m+Math.sin(b)*n*.6),e.stroke(),e.setLineDash([]),U(e,h,y,Math.min(38,r*.15),`Power Port`),l(e,o,m,b,48),i?A(e,o,m,13):d===0&&(A(e,o-52,m+30,14),e.fillStyle=`#fde68a`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`待吸入`,o-52,m+56)),me(e,n*.44,34,`吸球`,g()===1),me(e,n*.44+52,34,`射球`,_()===1),e.fillStyle=`#e2e8f0`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`駕駛站按鈕`,n*.44+26,66);let x=Math.abs(t.tx)<G,S=[`1 吸球 `+(i||u?`✓`:`…`),`2 瞄準 `+(x?`✓`:`…`),`3 射球 `+(u?`✓`:`…`)];e.font=`bold 12px sans-serif`,e.textAlign=`left`,S.forEach((t,n)=>{e.fillStyle=t.includes(`✓`)?`#86efac`:`#cbd5e1`,e.fillText(t,14,30+n*20)}),W(e,f,p,o+24,m-10,h,y),c(e,n,r,v())},statusText:v}}},Ie=750,Le={x:2.5,y:0},Q={x:4.3,y:1.3},$={x:5.6,y:-1.1},Re=21,ze={lessonId:`ir-4`,goal:`完整比賽：自動 15 秒（開出起始區 +5、射 3 球每球 +4、撿 2 球不計分）接手動（按 B 鈕一鍵瞄準射 2 球、再撿 2 球不計分、再射 2 球，手動每球 +2），總分達標 21 / 25 分（總限時 45 秒）。撿球本身不計分（與正式比賽相同），分數來自離開起始區與射進的球。通過後即可匯出你的完整 WPILib 專案。`,apiDoc:[`RobotProgram.periodic() 每 20ms 被呼叫一次；自動 15 秒接手動，總限時 45 秒`,`SmartDashboard：Phase（0 自動/1 手動）、WaypointIndex 階段、Distance/HeadingError（正值目標在左邊/逆時針）、BallsStored、TargetRpm；Limelight tx 正值目標在右邊，arcadeDrive zRotation 正值向左`,`階段：0 開出起始區（+5）→ 1 自動射 3 球（tx 起始 +7，每球 +4）→ 2 撿 2 球（intake+indexer 都開，不計分）→ 3 手動射球（等 B 鈕觸發，tx -11，每球 +2）→ 4 再撿 2 球 → 5 手動再射（tx +10）→ 6 完成`,`controller.getBButton() 手動射球鈕（按 0.5 秒，要 latch，換段重置）；indexer > 0.3 為 feed，|tx| < 1 度且飛輪到速才命中`,`自動 15 秒一到未做完直接跳階段 3，沒拿到的分數補不回來；總分達標 21 / 25`],sensorNames:[`phase`,`distance`,`headingError`,`waypointIndex`,`ballsStored`,`currentRpm`,`tx`,`buttonShoot`],outputFields:[`throttle`,`turn`,`intakePower`,`indexerPower`,`voltage`,`feed`],starter:`// 任務：完整比賽——自動 15 秒 + 手動兩輪射球，總分達標 21
double shootLatch = 0;
double lastWaypoint = -1;
double throttle = 0;
double turn = 0;
double intakePower = 0;
double indexerPower = 0;
double voltage = 0;
double feed = 0;

double calculate(double phase, double distance, double headingError,
                 double waypointIndex, double ballsStored, double currentRpm,
                 double tx, double buttonShoot) {
  // TODO 1：開車段（waypointIndex 0、2、4）：throttle 依 distance、turn 依 headingError，
  //         撿球段（2、4）同時開 intake 與 indexer
  // TODO 2：射球段（1、3、5）：turn 瞄準 tx、voltage 控制飛輪，|tx| 小且到速才 feed
  // TODO 3：手動射球段要等 buttonShoot 觸發後才射（latch，換段時重置）
  return 0;
}`,hint:`把前面學的組合起來：開車段同課 18（throttle = Distance × 0.45、zRotation = HeadingError × 0.02，夾角大先減速），撿球段 intake 與 indexer 都開；射球段同課 16（zRotation = -tx × 0.04、voltage 前饋+回授、|tx| < 0.7 且誤差 ≤ 50 才開 indexer）；手動段用 shootLatch 記住 B 鈕，WaypointIndex 改變時重置 latch。voltage 全程預轉飛輪省時間。`,timeoutSec:45,create(){let a=i(0,0),f={tx:0,omega:0},p=0,m=3,h=0,g=0,_=0,v=0,y=0,b=0,x=0,S=0,C=0,w=!1,T=-1,E=-1,D=!1,O=0,k=Math.round(ze.timeoutSec/e),j=()=>O<Ie?0:1,N=()=>p===1||p===3||p===5,ee=()=>p===0?Le:p===2?Q:p===4?$:null,P=()=>{let e=ee();if(!e)return{distance:0,headingError:0};let t=e.x-a.x,r=e.y-a.y;return{distance:Math.hypot(t,r),headingError:n((Math.atan2(r,t)-a.heading)*180/Math.PI)}},F=()=>+(T>=0&&O>=T&&O<T+Ne),I=(e,t,n)=>{p=e,f.tx=t,f.omega=0,w=e===1,T=n>=0?O+n:-1},L=[`0 開出起始區`,`1 自動射 3 球`,`2 撿 2 球`,`3 手動射球`,`4 再撿 2 球`,`5 手動再射`,`6 完成`],te=()=>(j()===0?`自動 AUTO 剩 `+Math.max(0,(Ie-O)*e).toFixed(1)+` s`:`手動 TELEOP`)+`　階段 `+L[Math.min(p,6)]+`　得分 `+g+` / 25（達標 21）　球 `+m+`　tx `+f.tx.toFixed(1)+` 度　時間 `+(O*e).toFixed(1)+` / `+ze.timeoutSec+` s`;return{sensors(){let e=P();return{phase:j(),distance:e.distance,headingError:e.headingError,waypointIndex:p,ballsStored:m,currentRpm:h,tx:f.tx,buttonShoot:F()}},step(n){let i=r(n,`throttle`,-1,1),s=r(n,`turn`,-1,1),c=r(n,`intakePower`,-1,1),l=r(n,`indexerPower`,-1,1),u=r(n,`voltage`,0,12),d=r(n,`feed`,0,1);N()&&H(f,s),o(a,t(i+s,-1,1),t(i-s,-1,1),.99,1.01),h=M(h,u),O+=1,C>0&&--C,E>=0&&(E+=1),F()===1&&(w=!0),O===Ie&&p<3&&I(3,-11,50),p===0&&P().distance<=Ee?(g+=5,I(1,7,-1)):N()?(d>.5&&w&&m>0&&C<=0&&(D=Math.abs(f.tx)<G&&Math.abs(3500-h)<=K,D&&(_+=1,p===1?(v+=1,g+=4):(y+=1,g+=2)),b+=1,--m,h=Math.max(0,h-q),C=ye,E=0),m<=0&&(p===1?(p=2,x=0,S=0):p===3&&j()===1?(p=4,x=0,S=0):p===5&&(p=6))):(p===2||p===4)&&(P().distance<=De&&c>.3&&l>.3&&x<2?(S+=1,S>=Oe&&(S=0,x+=1,m+=1,x>=2&&(p===2?I(3,-11,Math.max(0,Ie-O)+50):I(5,10,50)))):S=0);let T={timeSec:O*e,score:g,hits:_,autoHits:v,teleopHits:y,shots:b,ballsStored:m,waypointIndex:p,phase:j(),tx:f.tx,rpm:h};if(p>=6){let e=g>=Re;return{done:!0,passed:e,message:e?`完整比賽打完，總分 `+g+` / 25，達標！可以匯出你的機器人程式了。`:`比賽打完但總分 `+g+` / 25，未達標 21（自動進 `+v+` 球、手動進 `+y+` 球）——瞄準對齊且到速才 feed。`,metrics:T}}if(O>=k){let e=[];return p===0&&e.push(`未開出起始區（距路徑點還 `+P().distance.toFixed(2)+` m）`),p<=1&&e.push(`自動射球未完成（自動射進 `+v+` / 3 球）`),p===2||p===4?e.push(`撿球未完成（本段撿到 `+x+` / 2 球，距球堆 `+P().distance.toFixed(2)+` m，要進 0.65 m 內且 intake、indexer 都 > 0.3）`):p<2&&e.push(`尚未撿到自動段的 2 球`),p===3||p===5?e.push(`手動射球未完成（手動射進 `+y+` 球，車上還剩 `+m+` 球；檢查按鈕 latch、|tx| < 1 度與飛輪到速才 feed）`):p<3&&e.push(`尚未進入手動射球`),p===4&&e.push(`尚未完成最後手動射球`),{done:!0,passed:!1,message:`45 秒到，比賽未打完（階段 `+L[Math.min(p,6)]+`，得分 `+g+` / 25，達標 21）。未達成：`+e.join(`；`)+`。`,metrics:T}}return{done:!1,passed:!1,message:``,metrics:T}},draw(e,t,n){s(e,t,n);let r=d(t,n,-.6,6.6,-2.2,2.7);e.fillStyle=`rgba(37, 99, 235, 0.16)`,e.fillRect(r.px(-.6),r.py(-1.8),r.px(1)-r.px(-.6),r.py(1.8)-r.py(-1.8)),e.strokeStyle=`#60a5fa`,e.lineWidth=3,e.beginPath(),e.moveTo(r.px(1),r.py(-1.8)),e.lineTo(r.px(1),r.py(1.8)),e.stroke(),e.fillStyle=`#93c5fd`,e.font=`11px sans-serif`,e.textAlign=`center`,e.fillText(`起始區`,r.px(.2),r.py(-1.95)),u(e,r.px(Le.x),r.py(Le.y),Ee*r.scale,`路徑點`,p>0);let i=p<2?2:p===2?2-x:0;for(let t=0;t<i;t++)A(e,r.px(Q.x)+(t-.5)*34,r.py(Q.y),14);let o=p<4?2:p===4?2-x:0;for(let t=0;t<o;t++)A(e,r.px($.x)+(t-.5)*34,r.py($.y),14);e.fillStyle=`#fde68a`,e.font=`bold 11px sans-serif`,e.fillText(`球堆`,r.px(Q.x),r.py(Q.y)-24),e.fillText(`球堆 2`,r.px($.x),r.py($.y)+34),U(e,r.px(6.25),r.py(.4),Math.min(34,n*.13),`Power Port`),l(e,r.px(a.x),r.py(a.y),a.heading,44);for(let t=0;t<m;t++)A(e,r.px(a.x)-16+t*18,r.py(a.y)+34,9);he(e,(j()===0?`自動 AUTO`:`手動 TELEOP`)+`　階段 `+L[Math.min(p,6)]),me(e,t-44,34,`射球`,F()===1),e.fillStyle=`#e2e8f0`,e.font=`bold 13px sans-serif`,e.textAlign=`right`,e.fillText(`得分 `+g+` / 25`,t-84,40),W(e,E,D,r.px(a.x)+20,r.py(a.y)-8,r.px(6.25),r.py(.4)),c(e,t,n,te())},statusText:te}}},Be={[p.lessonId]:p,[g.lessonId]:g,[b.lessonId]:b,[T.lessonId]:T,[k.lessonId]:k,[I.lessonId]:I,[R.lessonId]:R,[z.lessonId]:z,[B.lessonId]:B,[V.lessonId]:V,[J.lessonId]:J,[X.lessonId]:X,[Ae.lessonId]:Ae,[Fe.lessonId]:Fe,[ze.lessonId]:ze},Ve=[`wpilib-2`,`wpilib-3`,`sensors-1`,`sensors-3`,`sensors-2`,`ir-3`,`command-1`,`command-2`,`ir-1`,`command-3`,`sensors-4`,`ir-2`,`wpilib-1`,`git-2`,`ir-4`],He=[`DriveSubsystem`,`IntakeSubsystem`,`ShooterSubsystem`],Ue=[`Main`,`Robot`,`RobotContainer`];function We(e){return e.replace(/\*\//g,`* /`).replace(/[\r\n]+/g,` `).trim()}function Ge(e){let t=Ve.indexOf(e);return t===-1?Ve.length:t}function Ke(e){let t=e.match(/public\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);if(t)return t[1];let n=e.match(/(?:^|\n)\s*(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);return n?n[1]:null}function qe(e){return(e.split(/[^A-Za-z0-9]+/).filter(Boolean).map(e=>e.charAt(0).toUpperCase()+e.slice(1)).join(``)||`Lesson`)+`Program`}function Je(e,t,n){let r=e.replace(/^\s*package\s+[\w.]+\s*;\s*\n?/,``);return n.map(e=>`// `+e).join(`
`)+`
package `+t+`;

`+r.replace(/\s+$/,``)+`
`}function Ye(e){let t=[],n=Object.keys(e||{}).sort((e,t)=>{let n=Ge(e)-Ge(t);return n===0?e.localeCompare(t):n});for(let r of n){let n=e[r];if(typeof n!=`string`||n.trim()===``)continue;let i=Ke(n);i?t.push({lessonId:r,className:i,code:n,isFragment:!1}):t.push({lessonId:r,className:qe(r),code:n,isFragment:!0})}return t}function Xe(e){return[`// 來源課次：`+e.lessonId+`（此課程式為無 class 宣告的片段，`,`// 已包進 `+e.className+` 以便編譯；原文逐字保留在類別內，`,`// 接上硬體時請把 calculate 邏輯搬進 periodic() 或指令中。）`,`package frc.robot.subsystems;`,``,`import edu.wpi.first.wpilibj2.command.SubsystemBase;`,``,`public class `+e.className+` extends SubsystemBase {`,e.code.replace(/\s+$/,``),`}`,``].join(`
`)}function Ze(){return`package frc.robot;

import edu.wpi.first.wpilibj.RobotBase;

/** 程式入口，不要在此加邏輯（WPILib 慣例）。 */
public final class Main {
  private Main() {}

  public static void main(String... args) {
    RobotBase.startRobot(Robot::new);
  }
}
`}function Qe(){return`package frc.robot;,,import edu.wpi.first.wpilibj.TimedRobot;,import edu.wpi.first.wpilibj2.command.Command;,import edu.wpi.first.wpilibj2.command.CommandScheduler;,,/** 機器人主類別：每 20ms 跑 CommandScheduler，自動/手動切換在此交接。 */,public class Robot extends TimedRobot {,  private RobotContainer robotContainer;,  private Command autonomousCommand;,,  @Override,  public void robotInit() {,    robotContainer = new RobotContainer();,  },,  @Override,  public void robotPeriodic() {,    CommandScheduler.getInstance().run();,  },,  @Override,  public void autonomousInit() {,    autonomousCommand = robotContainer.getAutonomousCommand();,    if (autonomousCommand != null) {,      CommandScheduler.getInstance().schedule(autonomousCommand);,    },  },,  @Override,  public void teleopInit() {,    if (autonomousCommand != null) {,      autonomousCommand.cancel();,    },  },,  @Override,  public void disabledInit() {,    // TODO（實機）：停用時確保所有機構輸出歸零。,  },},`.split(`,`).join(`
`)}function $e(e,t){let n=e.replace(/Subsystem$/,``);n=n.charAt(0).toLowerCase()+n.slice(1),n||=`subsystem`;let r=n,i=2;for(;t.has(r);)r=n+i,i+=1;return t.add(r),r}function et(e){let t=new Set([`controller`]),n=e.map(e=>({cls:e,varName:$e(e,t)})),r=n.find(e=>e.cls===`DriveSubsystem`),i=[`package frc.robot;`,``,`import edu.wpi.first.wpilibj2.command.Command;`,`import edu.wpi.first.wpilibj2.command.Commands;`,`import edu.wpi.first.wpilibj2.command.button.CommandXboxController;`];for(let e of n)i.push(`import frc.robot.subsystems.`+e.cls+`;`);i.push(``,`/**`,` * 操作介面集中管理：建立子系統、設定預設指令、綁定按鈕。`,` * 按鈕綁定範例在 configureBindings() 註解中，確認子系統方法存在後再取消註解。`,` */`,`public class RobotContainer {`);for(let e of n)i.push(`  private final `+e.cls+` `+e.varName+` = new `+e.cls+`();`);return i.push(`  private final CommandXboxController controller = new CommandXboxController(0);`,``,`  public RobotContainer() {`,`    configureBindings();`,`  }`,``,`  private void configureBindings() {`),r&&i.push(`    // 底盤預設指令：讀搖桿軸值（上推 getLeftY 為負，照真機）。`,`    // TODO（實機）：把軸值接到你的底盤駕駛方法，例如`,`    //   `+r.varName+`.arcadeDrive(-controller.getLeftY(), -controller.getRightX());`,`    `+r.varName+`.setDefaultCommand(`,`        Commands.run(`,`            () -> {`,`              double forward = -controller.getLeftY();`,`              double turn = -controller.getRightX();`,`              // TODO: `+r.varName+`.arcadeDrive(forward, turn);`,`              if (Math.abs(forward) + Math.abs(turn) < 0.0) {`,`                throw new IllegalStateException("unreachable");`,`              }`,`            },`,`            `+r.varName+`));`),i.push(`    // 按鈕綁定範例（確認對應子系統與方法後取消註解）：`,`    // controller.a().whileTrue(Commands.runEnd(intake::intake, intake::stop, intake));`,`    // controller.rightBumper().onTrue(Commands.runOnce(shooter::shoot, shooter));`,`    // controller.b().onTrue(Commands.runOnce(drive::resetGyro, drive));`,`  }`,``,`  public Command getAutonomousCommand() {`,`    // TODO（實機）：組裝自動指令（Commands.sequence / parallel），`,`    // 例如先射預裝球、再開出起始區。目前回傳不做事的指令避免空指標。`,`    return Commands.none();`,`  }`,`}`,``),i.join(`
`)}function tt(e){return e===`DriveSubsystem`?`package frc.robot.subsystems;

import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import edu.wpi.first.wpilibj.ADIS16470_IMU;
import edu.wpi.first.wpilibj.Encoder;
import edu.wpi.first.wpilibj.drive.DifferentialDrive;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

/** TODO：底盤子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */
public class DriveSubsystem extends SubsystemBase {
  // TODO（實機）：確認 CAN ID 與馬達型號（kBrushless=NEO 等無刷、kBrushed=CIM 等有刷）。
  private final SparkMax leftMotor = new SparkMax(1, MotorType.kBrushless);
  private final SparkMax rightMotor = new SparkMax(2, MotorType.kBrushless);
  private final DifferentialDrive drive = new DifferentialDrive(leftMotor, rightMotor);
  private final Encoder encoder = new Encoder(0, 1); // TODO（實機）：確認 DIO 通道
  private final ADIS16470_IMU gyro = new ADIS16470_IMU(); // TODO（實機）：確認陀螺儀型號

  public DriveSubsystem() {
    // DifferentialDrive 不會自動反轉右側；依實際接線確認是否需要反轉。
    // REVLib 2026 建議改用 SparkMaxConfig.inverted(true) + configure()，
    // setInverted 仍可編譯但已標記 deprecated。
    rightMotor.setInverted(true);
    encoder.setDistancePerPulse(0.001); // TODO（實機）：依輪徑/齒比計算
  }

  public void arcadeDrive(double xSpeed, double zRotation) {
    drive.arcadeDrive(xSpeed, zRotation);
  }

  public void stop() {
    drive.stopMotor();
  }

  public double getHeadingDeg() {
    return gyro.getAngle(); // 逆時針為正（依 IMU 安裝軸向確認）
  }

  public void resetGyro() {
    gyro.reset();
  }

  @Override
  public void periodic() {
    SmartDashboard.putNumber("HeadingDeg", getHeadingDeg());
    SmartDashboard.putNumber("DistanceMeters", encoder.getDistance());
  }
}
`:e===`IntakeSubsystem`?`package frc.robot.subsystems;

import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import edu.wpi.first.wpilibj.DigitalInput;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

/** TODO：進球/輸送子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */
public class IntakeSubsystem extends SubsystemBase {
  private final SparkMax intakeMotor = new SparkMax(3, MotorType.kBrushless);
  private final SparkMax indexerMotor = new SparkMax(4, MotorType.kBrushless);
  private final DigitalInput ballSensor = new DigitalInput(2); // TODO（實機）：確認 DIO 通道與極性

  public void intake() {
    intakeMotor.set(0.8);
    indexerMotor.set(0.5);
  }

  public void stop() {
    intakeMotor.stopMotor();
    indexerMotor.stopMotor();
  }

  public boolean hasBall() {
    // 多數光電感測器遮斷時 get() 為 false，極性依感測器型號確認。
    return !ballSensor.get();
  }

  @Override
  public void periodic() {
    SmartDashboard.putBoolean("HasBall", hasBall());
  }
}
`:`package frc.robot.subsystems;

import com.revrobotics.RelativeEncoder;
import com.revrobotics.spark.SparkLowLevel.MotorType;
import com.revrobotics.spark.SparkMax;
import edu.wpi.first.networktables.NetworkTableEntry;
import edu.wpi.first.networktables.NetworkTableInstance;
import edu.wpi.first.wpilibj.smartdashboard.SmartDashboard;
import edu.wpi.first.wpilibj2.command.SubsystemBase;

/** TODO：射手子系統骨架（尚無學員程式），依 README-實機調整.md 接上硬體。 */
public class ShooterSubsystem extends SubsystemBase {
  private final SparkMax flywheel = new SparkMax(5, MotorType.kBrushless);
  private final RelativeEncoder flywheelEncoder = flywheel.getEncoder();
  // TODO（實機）：Limelight 名稱若改過（例如 limelight-front），此處同步改。
  private final NetworkTableEntry txEntry =
      NetworkTableInstance.getDefault().getTable("limelight").getEntry("tx");
  private final NetworkTableEntry tvEntry =
      NetworkTableInstance.getDefault().getTable("limelight").getEntry("tv");

  public void setVoltage(double volts) {
    flywheel.setVoltage(volts);
  }

  public void stop() {
    flywheel.stopMotor();
  }

  public double getRpm() {
    return flywheelEncoder.getVelocity(); // REVLib 單位：RPM
  }

  public boolean hasTarget() {
    return tvEntry.getDouble(0.0) > 0.5;
  }

  public double getTxDeg() {
    return txEntry.getDouble(0.0);
  }

  @Override
  public void periodic() {
    SmartDashboard.putNumber("ShooterRpm", getRpm());
    SmartDashboard.putNumber("LimelightTx", getTxDeg());
  }
}
`}function nt(){return`// WPILib 2026 GradleRIO 專案（FRC 7526 課程匯出）。,// GradleRIO plugin 版本以 plugins.gradle.org 上 edu.wpi.first.GradleRIO,// 的最新 2026 版為準（匯出時為 2026.2.1）；WPILib 函式庫版本由 plugin 決定。,plugins {,    id 'java',    id 'edu.wpi.first.GradleRIO' version '2026.2.1',},,java {,    sourceCompatibility = JavaVersion.VERSION_17,    targetCompatibility = JavaVersion.VERSION_17,},,def ROBOT_MAIN_CLASS = 'frc.robot.Main',,// 部署目標：roboRIO。隊號讀自 .wpilib/wpilib_preferences.json（teamNumber）。,deploy {,    targets {,        roborio(getTargetTypeClass('RoboRIO')) {,            team = project.frc.getTeamNumber(),            debug = project.frc.getDebugOrDefault(false),            artifacts {,                frcJava(getArtifactTypeClass('FRCJavaArtifact')) {,                    jvmArgs.add('-XX:+UseConcGC'),                },                frcStaticFileDeploy(getArtifactTypeClass('FileTreeArtifact')) {,                    files = project.fileTree('src/main/deploy'),                    directory = '/home/lvuser/deploy',                },            },        },    },},,def deployArtifact = deploy.targets.roborio.artifacts.frcJava,,// 桌面模擬時設 true 可除錯 JNI；一般保持 false。,wpi.java.debugJni = false,,dependencies {,    implementation wpi.java.deps.wpilib(),    implementation wpi.java.vendor.java(),    roborioDebug wpi.java.deps.wpilibJniDebug(wpi.platforms.roborio),    roborioRelease wpi.java.deps.wpilibJniRelease(wpi.platforms.roborio),    nativeDebug wpi.java.deps.wpilibJniDebug(wpi.platforms.desktop),    nativeRelease wpi.java.deps.wpilibJniRelease(wpi.platforms.desktop),    simulationDebug wpi.java.enableSimulation() ? wpi.sim.enableDebug() : wpi.sim.enableRelease(),    simulationRelease wpi.sim.enableRelease(),},,jar {,    from { configurations.runtimeClasspath.collect { it.isDirectory() ? it : zipTree(it) } },    manifest edu.wpi.first.gradlerio.GradleRIOPlugin.javaManifest(ROBOT_MAIN_CLASS),    duplicatesStrategy = DuplicatesStrategy.INCLUDE,},,wpi.sim.addGui().defaultEnabled = true,wpi.sim.addDriverstation(),`.split(`,`).join(`
`)}function rt(){return`// GradleRIO 需要 frcmaven 與 plugin portal 兩個來源。
pluginManagement {
    repositories {
        maven { url = 'https://frcmaven.wpi.edu/artifactory/release/' }
        gradlePluginPortal()
    }
}

rootProject.name = 'frc-7526-robot'
`}function it(){return`# Gradle / Java
.gradle/
build/
out/
*.class

# WPILib / 部署產物
.wpilib/*.log
src/main/deploy/.DS_Store

# IDE
.idea/
*.iml
.vscode/*
!.vscode/settings.json
!.vscode/launch.json

# OS
.DS_Store
Thumbs.db
`}function at(){return JSON.stringify({enableCppIntellisense:!1,currentLanguage:`java`,projectYear:`2026`,teamNumber:7526},null,4)+`
`}var ot=`{
    "fileName": "REVLib.json",
    "name": "REVLib",
    "version": "2026.0.5",
    "frcYear": "2026",
    "uuid": "3f48eb8c-50fe-43a6-9cb7-44c86353c4cb",
    "mavenUrls": [
        "https://maven.revrobotics.com/"
    ],
    "jsonUrl": "https://software-metadata.revrobotics.com/REVLib-2026.json",
    "javaDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-java",
            "version": "2026.0.5"
        }
    ],
    "jniDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-driver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibBackendDriver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibWpiBackendDriver",
            "version": "2026.0.5",
            "skipInvalidPlatforms": true,
            "isJar": false,
            "validPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        }
    ],
    "cppDependencies": [
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-cpp",
            "version": "2026.0.5",
            "libName": "REVLib",
            "headerClassifier": "headers",
            "sharedLibrary": false,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "REVLib-driver",
            "version": "2026.0.5",
            "libName": "REVLibDriver",
            "headerClassifier": "headers",
            "sharedLibrary": false,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibBackendDriver",
            "version": "2026.0.5",
            "libName": "BackendDriver",
            "sharedLibrary": true,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
        },
        {
            "groupId": "com.revrobotics.frc",
            "artifactId": "RevLibWpiBackendDriver",
            "version": "2026.0.5",
            "libName": "REVLibWpi",
            "sharedLibrary": true,
            "skipInvalidPlatforms": true,
            "binaryPlatforms": [
                "windowsx86-64",
                "linuxarm64",
                "linuxx86-64",
                "linuxathena",
                "linuxarm32",
                "osxuniversal"
            ]
            }
    ]
}
`;function st(e,t,n,r){let i=[`# 實機調整說明（上機器人前必讀）`,``,`這是由 FRC 7526 課程匯出的 WPILib 2026 專案`+(e?`（學員：`+e+`）`:``)+`。骨架與代表程式已用真 WPILib 2026.2.2 + REVLib 2026.0.5 編譯驗證，`,`但課程模擬的硬體假設與你的真機器人一定有出入，逐項核對下面清單再上電。`,``,`## 匯出內容`,``];if(t.length>0){i.push(`已嵌入的學員程式（同名類別取最後一課版本）：`,``);for(let e of t)i.push("- `"+e.className+"` ← 課次 `"+e.lessonId+"`");i.push(``)}else i.push(`尚無學員程式，全部為 TODO 骨架；完成課程後重新匯出即可嵌入。`,``);if(n.length>0){i.push("較早的同名版本保存在 `docs/student-history/`（.txt，不參與編譯），",`想保留的邏輯請自行搬回正式子系統檔：`,``);for(let e of n)i.push("- `docs/student-history/"+e.lessonId+`-`+e.className+".java.txt`");i.push(``)}return r.length>0&&i.push(`以下子系統尚無學員程式，使用 TODO 骨架：`+r.map(e=>"`"+e+"`").join(`、`)+`。`,``),i.push(`## 1. CAN ID 與馬達型號`,``,`課程假設：左底盤 SparkMax(1)、右底盤 SparkMax(2)、intake SparkMax(3)、`,`indexer SparkMax(4)、flywheel SparkMax(5)。實機請用 REV Hardware Client`,`逐一確認每顆 SparkMax 的 CAN ID 與韌體版本，並同步改程式中的數字。`,``,"- `new SparkMax(id, MotorType.kBrushless)`：NEO/NEO 550 等無刷馬達用","  `kBrushless`；CIM/Mini CIM 等有刷馬達必須改 `kBrushed`，寫錯會損壞馬達。",`- 若底盤是 TalonFX/Kraken（CTRE），需改用 Phoenix 6 vendordep 與`,"  `TalonFX` 類別，SparkMax 程式不能直接套用。","- 右側底盤反轉：`DifferentialDrive` 不會自動反轉右側。骨架用","  `rightMotor.setInverted(true)`（REVLib 2026 已標 deprecated，建議改","  `SparkMaxConfig` 的 `inverted(true)` + `configure(...)`）；依實際齒輪箱",`  方向確認，架高機器人低速測試前進方向是否正確。`,"- 設定電流限制（`smartCurrentLimit`）與 idle mode（煞車/滑行），",`  避免跳閘與機構下垂；數值依機構負載調整，不要照抄範例。`,``,`## 2. 感測器接線`,``,"- `Encoder(0, 1)` 是 roboRIO DIO 0/1 通道的外部編碼器；確認 A/B 相接線、","  方向（前進時 `getDistance()` 應增加，否則 `setReverseDirection(true)`","  或交換 A/B），並依輪徑、齒比、每圈脈衝數重算 `setDistancePerPulse`。","  若改用 NEO 內建編碼器，改讀 `sparkMax.getEncoder()`：`getPosition()`","  單位是馬達轉數、`getVelocity()` 單位是 RPM，都要乘齒比換算。","- `DigitalInput(2)` 球感測：確認 DIO 通道與極性。多數光電感測器遮斷時","  `get()` 回傳 false，骨架 `hasBall()` 已取反；上電後用手遮斷驗證",`  SmartDashboard 的 HasBall 是否正確翻轉。`,`- 限位開關、類比感測器等課程未用到的感測器，實機有裝就要補讀取與保護邏輯。`,``,`## 3. 陀螺儀`,``,"- 課程用 `ADIS16470_IMU`（SPI 介面，`getAngle()` 逆時針為正）。",`  若實機是 navX、Pigeon 2 或 ADIS16448，需換對應 vendordep 與類別，`,`  並確認正負方向與安裝軸向（yaw 軸朝上/朝下會翻轉正負）。`,"- 開機校準期間機器人必須靜止；`reset()` 的時機放在 autonomousInit 或",`  按鈕綁定，不要每 tick 重置。`,``,`## 4. Limelight`,``,"- 程式讀 NetworkTables 表 `limelight` 的 `tx`/`ty`/`tv`","  （`getDouble(0.0)` 預設值必填）。若 Limelight 改名（例如","  `limelight-front`），程式中的表名要同步改；多顆 Limelight 各用不同表名。","- 確認 Limelight pipeline、曝光、LED 模式與安裝角度；`ty` 換算距離的",`  公式依實際安裝高度/仰角重新校準，不要照抄課程常數。`,"- `tv` 為 0（無目標）時不要用 tx/ty 做控制，先寫好無目標時的行為。",``,`## 5. 控制參數`,``,`- PID 增益、飛輪前饋（電壓/RPM）、容差都是模擬值，實機必須重新調校：`,`  從低增益開始、架高或限流測試、看 SmartDashboard 曲線逐步加大。`,"- `SmartDashboard.getNumber(key, default)` 第二參數是預設值必填；",`  課程情境注入的 TargetRpm/TargetDistance 等，實機改由儀表板或常數提供。`,``,`## 6. 建置與部署到 roboRIO（概要）`,``,`1. 安裝 WPILib 2026 VS Code（含 JDK 17 與 GradleRIO 工具鏈）。`,"2. 本 zip 不含 Gradle wrapper（`gradlew`）：用 WPILib VS Code 開啟此資料夾，","   或在已安裝 Gradle 的環境執行 `gradle wrapper` 產生 wrapper 後再建置。","   （或先用 WPILib 範本建立空專案，再把本專案的 `src/`、`vendordeps/`、","   `build.gradle` 覆蓋過去。）","3. 確認 `.wpilib/wpilib_preferences.json` 的 `teamNumber` 為 7526",`   （或你的隊號），roboRIO 已刷 2026 映像檔且網路可達`,"   （USB 或隊伍 Wi-Fi，`roboRIO-7526-FRC.local`）。","4. 先桌面編譯：`./gradlew build`（或 WPILib: Build Robot Code），","   修完編譯錯誤再部署；可用 `./gradlew simulateJava` 先跑模擬 GUI。","5. 部署：`./gradlew deploy`（或 WPILib: Deploy Robot Code）。",`6. 開 Driver Station，確認 Robot Code 綠燈、無 CAN 錯誤訊息；`,`   第一次 Enable 前架高機器人、機構周圍淨空、低速逐一測試每個子系統，`,`   方向錯誤立刻 Disable。`,``,`## 7. 安全提醒`,``,`- 第一次上電逐一子系統測試，不要一次全部接完才 Enable。`,`- 飛輪/射手機構測試時前方淨空，戴護目鏡；自動模式先在架高狀態驗證。`,`- 程式改完先 commit 到 Git，再部署，方便出問題時回復上一版。`,``),i.join(`
`)}function ct(e,t){let n=e&&typeof e==`object`?e:{},r=typeof t==`string`&&t.trim()!==``?We(t):null,i=Ye(n),a=new Map;for(let e of i)a.set(e.className,e);let o=i.filter(e=>a.get(e.className)===e),s=i.filter(e=>a.get(e.className)!==e),c=[{path:`build.gradle`,content:nt()},{path:`settings.gradle`,content:rt()},{path:`.gitignore`,content:it()},{path:`.wpilib/wpilib_preferences.json`,content:at()},{path:`vendordeps/REVLib.json`,content:ot},{path:`src/main/deploy/.gitkeep`,content:``}],l=new Map(o.map(e=>[e.className,e])),u=l.get(`Main`);c.push({path:`src/main/java/frc/robot/Main.java`,content:u?Je(u.code,`frc.robot`,[`來源課次：`+u.lessonId]):Ze()});let d=l.get(`Robot`);c.push({path:`src/main/java/frc/robot/Robot.java`,content:d?Je(d.code,`frc.robot`,[`來源課次：`+d.lessonId]):Qe()});let f=[],p=[];for(let e of He)f.push(e),l.has(e)||p.push(e);for(let e of o)Ue.includes(e.className)||f.includes(e.className)||f.push(e.className);for(let e of f){let t=l.get(e),n;n=t?t.isFragment?Xe(t):Je(t.code,`frc.robot.subsystems`,[`來源課次：`+t.lessonId+`（學員程式原文，僅 package 行正規化）`]):tt(e),c.push({path:`src/main/java/frc/robot/subsystems/`+e+`.java`,content:n})}let m=l.get(`RobotContainer`);c.push({path:`src/main/java/frc/robot/RobotContainer.java`,content:m?Je(m.code,`frc.robot`,[`來源課次：`+m.lessonId]):et(f)});for(let e of s)c.push({path:`docs/student-history/`+e.lessonId+`-`+e.className+`.java.txt`,content:`// 來源課次：`+e.lessonId+`（同名類別 `+e.className+` 的較早版本，原文保存，不參與編譯）
`+e.code.replace(/\s+$/,``)+`
`});return c.push({path:`README-實機調整.md`,content:st(r,o,s,p)}),c}var lt=(()=>{let e=new Uint32Array(256);for(let t=0;t<256;t+=1){let n=t;for(let e=0;e<8;e+=1)n=n&1?0xedb88320^n>>>1:n>>>1;e[t]=n>>>0}return e})();function ut(e){let t=0xffffffff;for(let n=0;n<e.length;n+=1)t=lt[(t^e[n])&255]^t>>>8;return(t^0xffffffff)>>>0}function dt(e){let t=Math.min(2107,Math.max(1980,e.getFullYear()))-1980<<9|e.getMonth()+1<<5|e.getDate();return{time:e.getHours()<<11|e.getMinutes()<<5|Math.floor(e.getSeconds()/2),day:t}}function ft(e){let t=new TextEncoder,{time:n,day:r}=dt(new Date),i=[],a=[],o=0;for(let s of e){let e=t.encode(s.path.replace(/^\/+/,``)),c=t.encode(s.content),l=ut(c),u=new DataView(new ArrayBuffer(30));u.setUint32(0,67324752,!0),u.setUint16(4,20,!0),u.setUint16(6,2048,!0),u.setUint16(8,0,!0),u.setUint16(10,n,!0),u.setUint16(12,r,!0),u.setUint32(14,l,!0),u.setUint32(18,c.length,!0),u.setUint32(22,c.length,!0),u.setUint16(26,e.length,!0),u.setUint16(28,0,!0),i.push(new Uint8Array(u.buffer),e,c);let d=new DataView(new ArrayBuffer(46));d.setUint32(0,33639248,!0),d.setUint16(4,20,!0),d.setUint16(6,20,!0),d.setUint16(8,2048,!0),d.setUint16(10,0,!0),d.setUint16(12,n,!0),d.setUint16(14,r,!0),d.setUint32(16,l,!0),d.setUint32(20,c.length,!0),d.setUint32(24,c.length,!0),d.setUint16(28,e.length,!0),d.setUint32(42,o,!0),a.push(new Uint8Array(d.buffer),e),o+=30+e.length+c.length}let s=a.reduce((e,t)=>e+t.length,0),c=new DataView(new ArrayBuffer(22));c.setUint32(0,0x6054b50,!0),c.setUint16(8,e.length,!0),c.setUint16(10,e.length,!0),c.setUint32(12,s,!0),c.setUint32(16,o,!0);let l=o+s+22,u=new Uint8Array(l),d=0;for(let e of[...i,...a,new Uint8Array(c.buffer)])u.set(e,d),d+=e.length;return u}function pt(e,t,n){if(typeof document>`u`||typeof URL>`u`)throw Error(`downloadWpilibProject 只能在瀏覽器環境呼叫`);let r=ct(e,t),i=ft(r),a=new Blob([i.buffer],{type:`application/zip`}),o=URL.createObjectURL(a),s=typeof n==`string`&&n.trim()!==``?n.trim():`frc-7526-wpilib-project.zip`,c=document.createElement(`a`);return c.href=o,c.download=s,document.body.appendChild(c),c.click(),c.remove(),setTimeout(()=>URL.revokeObjectURL(o),1e3),r}export{pt as n,Be as r,Ve as t};