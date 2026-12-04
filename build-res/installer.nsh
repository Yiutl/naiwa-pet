; 奶蛙桌宠：安装时注册右键菜单「召唤奶蛙吃掉文件」，卸载时删除（HKCU，无需管理员）
!macro customInstall
  WriteRegStr HKCU "Software\Classes\*\shell\NaiwaEat" "" "召唤奶蛙吃掉文件"
  WriteRegStr HKCU "Software\Classes\*\shell\NaiwaEat" "Icon" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}",0'
  WriteRegStr HKCU "Software\Classes\*\shell\NaiwaEat\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--eat=%1"'
  WriteRegStr HKCU "Software\Classes\Directory\shell\NaiwaEat" "" "召唤奶蛙吃掉文件"
  WriteRegStr HKCU "Software\Classes\Directory\shell\NaiwaEat" "Icon" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}",0'
  WriteRegStr HKCU "Software\Classes\Directory\shell\NaiwaEat\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--eat=%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\*\shell\NaiwaEat"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\NaiwaEat"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.valthoniss.naiwapet"
!macroend
