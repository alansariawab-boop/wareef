window.APP_MODE='wareef';
window.APP_PROJECT=new URLSearchParams(location.search).get('project')==='najd'?'najd':'livein';

if(document.documentElement.dataset.role&&sessionStorage.getItem('wareef-session')!==document.documentElement.dataset.role){location.replace('./index.html');}
