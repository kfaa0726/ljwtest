# 광고정보센터 임시 홈페이지

광고정보센터 공개 페이지와 콘텐츠 관리자입니다. GitHub Pages의 프로젝트 주소에서 실행되도록 모든 내부 경로를 상대 경로로 구성했습니다.

## GitHub Pages 배포

이 사이트의 파일은 `kfaa0726/ljwtest` 저장소의 `main` 브랜치에서 `adic/` 아래에 둡니다. GitHub Pages에서 루트로 운영 중인 KOSAC 사이트와 함께 배포됩니다.

- 공개 홈페이지 https://kfaa0726.github.io/ljwtest/adic/
- 관리자 https://kfaa0726.github.io/ljwtest/adic/admin/

## 관리자 사용

1. GitHub의 **Settings → Developer settings → Personal access tokens → Fine-grained tokens**에서 토큰을 만듭니다. 소유자는 `kfaa0726`, 저장소는 `ljwtest`만 선택하고 **Repository permissions → Contents → Read and write** 권한을 지정합니다.
2. 관리자 화면의 토큰 입력란에서 연결합니다. 토큰은 현재 페이지 메모리에서만 쓰고, 새로고침하거나 연결을 해제하면 지워집니다. 토큰은 GitHub API 요청에만 사용합니다.
3. 자료나 공지를 작성한 뒤 **변경 목록에 추가**를 누릅니다. 삭제, 수정과 홈 상단 공지 지정도 같은 변경 목록에 들어갑니다.
4. **GitHub에 저장 및 공개**를 누르면 저장소 기본 브랜치의 `adic/data/content.json`이 업데이트됩니다. Pages 배포가 끝난 뒤 공개 화면에서 확인하세요.
5. 다른 편집으로 원본 파일이 바뀌면 GitHub의 파일 SHA 확인으로 덮어쓰기를 막습니다. 저장에 실패하면 편집 내용은 현재 탭에 유지됩니다.

관리자 화면은 누구나 열 수 있으며, 콘텐츠를 저장하려면 해당 저장소에 쓰기 권한이 있는 토큰이 필요합니다. 토큰의 Contents 권한은 GitHub에서 저장소 단위로 부여됩니다. 자료 파일은 공개 HTTPS 주소를 입력하는 방식입니다. 저장소와 Git 기록에는 공개용 콘텐츠만 올립니다. 최초 콘텐츠는 운영 안내와 관련 서비스 링크입니다. 광고물 아카이브는 관리자가 공개 자료를 등록하면 채워집니다.

## 로컬 확인

저장소 루트에서 `python3 -m http.server 8000`을 실행한 뒤 `http://localhost:8000/`와 `http://localhost:8000/admin/`을 엽니다.
