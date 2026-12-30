let count = 0;
const button = document.createElement('button');
button.type = 'button';
button.textContent = 'Clicked 0 times';
button.onclick = () => {
  button.textContent = `Clicked ${++count} times`;
};
document.getElementById('app').append(button);
