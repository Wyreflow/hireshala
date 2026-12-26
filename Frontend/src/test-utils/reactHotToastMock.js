export const createReactHotToastMock = ({
  toastInfo,
  toastSuccess,
  toastError,
}) => {
  const toastFn = (...args) => toastInfo(...args);
  toastFn.success = (...args) => toastSuccess(...args);
  toastFn.error = (...args) => toastError(...args);
  return { default: toastFn };
};
