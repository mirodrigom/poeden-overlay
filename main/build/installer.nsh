; A page of the installer, after the folder: whether to set up the comparison
; with the build. It downloads nothing. The app opens that part of its settings
; the first time, and the player installs PoB Redux from there.
; electron-builder includes this file by its name.

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh
  Var PoedenBuildBox
  Var PoedenBuildWanted

  !macro customPageAfterChangeDir
    Page custom PoedenBuildPage PoedenBuildLeave

    Function PoedenBuildPage
      ${If} ${isUpdated}
        Abort
      ${EndIf}
      ; The box of the page, in any Spanish
      IntOp $0 $LANGUAGE & 0x3FF
      ${If} $0 = 0x0A
        StrCpy $1 "Comparar con mi build"
        StrCpy $2 "Opcional, para Path of Exile 2"
        StrCpy $3 "El overlay puede decirte si un ítem es mejor que el que tenés puesto. Para eso usa PoB Redux, un programa gratis de otro autor (pobredux.com), de unos 60 MB."
        StrCpy $4 "Quiero comparar los ítems con mi build"
        StrCpy $5 "Al abrir el overlay vas a ver un botón para descargarlo. También podés hacerlo después, en Ajustes > Mi build."
      ${Else}
        StrCpy $1 "Compare with my build"
        StrCpy $2 "Optional, for Path of Exile 2"
        StrCpy $3 "The overlay can say if an item is better than the one you have. It needs PoB Redux, a free program of another author (pobredux.com), of about 60 MB."
        StrCpy $4 "I want to compare the items with my build"
        StrCpy $5 "When the overlay opens, you will see a button to download it. You can also do it later, in Settings > My build."
      ${EndIf}
      !insertmacro MUI_HEADER_TEXT $1 $2
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}
      ${NSD_CreateLabel} 0 0 100% 36u $3
      Pop $0
      ${NSD_CreateCheckbox} 0 44u 100% 12u $4
      Pop $PoedenBuildBox
      ${NSD_SetState} $PoedenBuildBox $PoedenBuildWanted
      ${NSD_CreateLabel} 0 64u 100% 30u $5
      Pop $0
      nsDialogs::Show
    FunctionEnd

    Function PoedenBuildLeave
      ${NSD_GetState} $PoedenBuildBox $PoedenBuildWanted
    FunctionEnd
  !macroend

  ; The app removes this file when it reads it (see src/pob-app.ts).
  !macro customInstall
    ${If} $PoedenBuildWanted == ${BST_CHECKED}
      SetShellVarContext current
      CreateDirectory "$APPDATA\${APP_PACKAGE_NAME}"
      FileOpen $0 "$APPDATA\${APP_PACKAGE_NAME}\set-up-build" w
      FileClose $0
      ${If} $installMode == "all"
        SetShellVarContext all
      ${EndIf}
    ${EndIf}
  !macroend
!endif
